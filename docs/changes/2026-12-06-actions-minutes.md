# Actions minutes and public repos (REQ-077)

Run time since Dec 1 on the nine private repos was about 1,816 minutes (zillions 690, cleanguys 323, almash 308, tokenrocket.ca 155, ajar 143, boook.ca 68, piggybank 67, buybackprogram.ca 33, adrunners 29). Most of it was full `ci` runs started by hand (`workflow_dispatch`), then the same CI again on pull request and push. The schedule in server-health fired three times and is not a cause. Public repositories get free minutes.

History was rewritten on all nine repos on Dec 6: the owner's name, one mailbox and one domain were replaced, and `infra/server/host` and `infra/server/known_hosts` were removed from almash history. The address and host key now come from the repository variables `SERVER_HOST` and `SERVER_KNOWN_HOSTS` (written to those two files at the start of each job, which are gitignored).
