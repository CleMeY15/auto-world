"""One issuance clock for all discovery, scan, head and retry requests."""

import random
import threading
import time
from collections import deque


class Halt(Exception):
    """Fixed operational reason safe to expose in the journal."""


class Governor:
    def __init__(self, maximum, clock=time.monotonic):
        self.maximum = maximum
        self.rate = min(0.4, maximum)
        self.clock = clock
        self.condition = threading.Condition()
        self.next = self.ramp_at = clock()
        self.failures: deque[float] = deque()
        self.errors = 0
        self.backoff = 0.0
        self.latency = None
        self.halted = None

    def cap(self, maximum):
        """Change the ceiling; a raised ceiling is reached by the usual ramp."""
        with self.condition:
            self.maximum = maximum
            self.rate = min(self.rate, maximum)

    def pause(self, seconds):
        """Sleep that a halt (for instance SIGTERM) interrupts at once."""
        with self.condition:
            if not self.halted and seconds > 0:
                self.condition.wait_for(lambda: self.halted, timeout=seconds)

    def halt(self, reason):
        with self.condition:
            self.halted = self.halted or reason
            self.condition.notify_all()

    def acquire(self):
        with self.condition:
            while not self.halted:
                now = self.clock()
                if now >= self.next:
                    self.next = now + (1 + random.uniform(0, 0.08)) / self.rate
                    return
                self.condition.wait(self.next - now)
            raise Halt(self.halted)

    def slowdown(self, reason, retry_after=0):
        with self.condition:
            now = self.clock()
            self.errors += 1
            while self.failures and self.failures[0] < now - 300:
                self.failures.popleft()
            self.failures.append(now)
            self.rate = max(min(0.1, self.maximum), self.rate / 2)
            self.backoff = max(2 ** len(self.failures), retry_after)
            self.next = max(self.next, now + self.backoff)
            self.ramp_at = self.next
            if len(self.failures) >= 3 or retry_after > 300:
                self.halt(reason)
                raise Halt(reason)
            self.condition.notify_all()

    def success(self, elapsed):
        with self.condition:
            now = self.clock()
            baseline = self.latency
            self.latency = (
                elapsed if baseline is None else 0.9 * baseline + 0.1 * elapsed
            )
            if baseline is not None and elapsed > max(2, 2 * baseline):
                self.rate = max(min(0.1, self.maximum), self.rate / 2)
                self.backoff = min(60, max(2, self.backoff * 2))
                self.next = max(self.next, now + self.backoff)
                self.ramp_at = now + self.backoff
            elif now - self.ramp_at >= 60:
                self.rate = min(self.maximum, self.rate * 1.25)
                self.ramp_at = now
                self.backoff = 0
