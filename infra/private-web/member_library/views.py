import json
import sqlite3

from django.core.exceptions import RequestDataTooBig
from django.db import IntegrityError, OperationalError
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.utils.crypto import constant_time_compare

from .contract import command_valid, document_valid


def reply(status, **body):
    response = JsonResponse(body, status=status)
    response["Cache-Control"] = "private, no-store"
    return response


def unique_object(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError
    return result


def collection(request, modify=False):
    try:
        return handle(request, modify)
    except OperationalError as error:
        code = getattr(error.__cause__, "sqlite_errorcode", 0) & 255
        if code in (sqlite3.SQLITE_LOCKED, sqlite3.SQLITE_BUSY):
            return reply(503)
        raise


def handle(request, modify):
    from gateway import library_enabled, session_scope
    if not library_enabled():
        return reply(404)
    if request.method != ("POST" if modify else "GET"):
        return reply(405)
    if not request.user.is_authenticated:
        return reply(401)
    if not constant_time_compare(request.headers.get("X-Aw-Expected-Scope", ""), session_scope(request)):
        return reply(403)
    if request.META.get("QUERY_STRING") or (not modify and request.read(1)):
        return reply(400)
    command = None
    if modify:
        if request.content_type != "application/json":
            return reply(415)
        try:
            raw = request.read(16385)
            if len(raw) > 16384:
                return reply(413)
            command = json.loads(raw.decode("utf8"), object_pairs_hook=unique_object)
            if not command_valid(command):
                return reply(400)
        except RequestDataTooBig:
            return reply(413)
        except (ValueError, RecursionError):
            return reply(400)
    return apply(request, command)


def apply(request, command):
    from .models import Collection
    records = Collection.objects.filter(owner=request.user)
    row = records.first()
    if row and (row.format != 1 or not document_valid(row.document)):
        return reply(409)
    revision = row.revision if row else 0
    document = row.document if row else {"favorites": [], "searches": []}
    if command is not None:
        if command["revision"] != revision:
            return reply(409)
        favorite = "id" in command
        entries = document["favorites" if favorite else "searches"]
        key = command["id" if favorite else "criteria"]
        index = next((i for i, item in enumerate(entries) if (item if favorite else item["criteria"]) == key), None)
        if command["op"].startswith("add"):
            if index is not None or len(entries) >= (12 if favorite else 8):
                return reply(409)
            entries.append(key if favorite else {"name": command["name"], "criteria": key})
        elif index is None:
            return reply(409)
        else:
            entries.pop(index)
        if row:
            if not records.filter(revision=revision, format=1).update(revision=revision+1, document=document):
                return reply(409)
        else:
            try:
                Collection.objects.create(owner=request.user, revision=1, document=document)
            except IntegrityError:
                return reply(409)
        revision += 1
    return reply(200, format=1, revision=revision, **document, csrf=get_token(request))
