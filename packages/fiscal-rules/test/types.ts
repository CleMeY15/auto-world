import { estimateRegistration, type Fact, type RegistrationFacts } from "../src/index.js";

const declaredPower: Fact<number> = { value: 5, provenance: "certificate", confidence: "supported" };
const facts: RegistrationFacts = { powerCv: declaredPower };
const result = estimateRegistration(facts, "2026-12-02");
const post = result.posts.Y1;

if (post.status === "calculated") {
  const cents: number = post.cents;
  void cents;
} else {
  const reason: string = post.reason;
  void reason;
}
