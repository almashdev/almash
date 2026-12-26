# Kit 0.104.4: a public item page keeps its id (REQ-140)

The leads route masks record ids in page paths. A site whose public item page is named by an id (Ajar `/ask/<id>`) could not tell which item was looked at or asked about. `LeadsDeps.publicPage` names those pages; everything else is masked as before.
