# Kit 0.99.1: the Speak button no longer covers Save (REQ-135)

**Fault.** After a person typed in a long text box, "Speak instead of typing" stood under the box, on top of the button that saves or
sends. A press on Save started the microphone and nothing was saved. Seen on a phone in CleanGuys (an Admin job, a claim) and
TokenRocket (a weekly report, agent instructions, a sales page). A site that moved the button with its own CSS did not have it.

**Fix.** The button stands inside the foot of the box. The box keeps its height, so nothing on the page moves, and the line being typed
stays above the button. The "microphone is blocked" note keeps to the width of the box and goes away when the person types on.

**What a brand does.** Take the tag. Boook, Zillions and AdRunners can drop their own `[data-voice-button]` rules: the kit now sets the
place itself, so those rules do nothing or only add a margin.

Checked: the five processes that stopped in CleanGuys and TokenRocket now go through on a phone, and the box was looked at on a phone
and a desktop. Real speech was not tried: the test browser has no microphone.
