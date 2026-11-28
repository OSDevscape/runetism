# ADR-0007 — Web/Node playable prototype precedes the Unreal client. *Accepted (by necessity)*
Context: the dev environment used so far cannot run Unreal Engine or .NET. To get a genuinely playable, testable game now, the authoritative rules, data pipeline, protocol and a 3D web client were built in Node.js + three.js.
Decision: `03-Game_Servers/proto-server` is the **reference implementation** of the rules; `06-Game_Data/*.json` is shared, engine-neutral content. The UE5 client and ASP.NET backend (ADR-0001..0006) will port these rules and protocol; the Node tests become the conformance suite.
Consequences: not the final tech stack; file-based saves replace PostgreSQL (prototype only); one process, one world.
