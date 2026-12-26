# Kit 0.109.1: "we have passed your question on" opens a To do too (REQ-050)

**Fault.** A live answer said "a late arrival is decided by our team, so we have passed your question on". `app._agent_says_person` only knew "passed ... to our team", so the work was called done and no person was told.

**Now** (`sql/agents-always-answer.sql.tmpl`): passed on, passed along, handed over, and "we have asked (told, alerted) our team" count as leaving it to a person. "Our team writes the price after seeing the details" does not.

A business that has the earlier text takes one small migration that changes the function's line. Test: `src/sql/tests/58_agents_always_answer.sql`.
