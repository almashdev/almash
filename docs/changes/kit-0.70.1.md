# Kit 0.70.1: the page-width check waits when a site asks it to (REQ-081)

After Boook's deploy of Dec 25 the live check opened 120 pages in 29 seconds. The site's own crowd limit answered 22 of them with 429 and the check called them faults. It now waits the time in `Retry-After` (at most a minute, three times) and opens the page again. Run on boook.ca: 60 pages at 375 and 1440, 0 problems.
