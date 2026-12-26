# Kit 0.99.18: a business with no phone line never asks for a phone number in the chat (REQ-135)

**Fault.** The live chat asked every visitor for "Phone or email". A business that has no phone line (TokenRocket) took a number, closed the chat as "follow up", and had no way to answer.

**New.** `BrandChat.emailOnly: true` (the assistant asks for an email) and `<ChatWidget emailOnly />` (the box asks for an email and takes only an email). The default is as before.

**A brand with a phone line:** nothing to do. **A brand without one:** set both. No migration. Test: `packages/kit/src/chat/chat.test.ts`.
