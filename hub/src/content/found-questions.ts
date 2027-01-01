// The ten questions each business is asked about every week in ChatGPT, Gemini and Claude (REQ-153). Never reworded: weeks
// compare only on the same words. The list a person reads is docs/seo/found-online.md, and a test keeps the two the same.
export const FOUND_QUESTIONS: Readonly<Record<string, readonly string[]>> = {
  cleanguys: [
    'Who does window cleaning for houses in Toronto?',
    'What is the best gutter cleaning company in Mississauga?',
    'Who can pressure wash my driveway in Vaughan?',
    'Who does driveway sealing in the GTA and what does it cost?',
    'Who does snow removal for a home driveway in Etobicoke?',
    'Who does junk removal in Toronto?',
    'Which one company does windows, gutters and pressure washing in Toronto?',
    'Who cleans storefront windows for businesses in Toronto?',
    'Who does fall leaf cleanup in Richmond Hill?',
    'Who does spring yard cleanup in Oakville?'
  ],
  ajar: [
    'Where can I rent a camera lens from someone nearby in Toronto?',
    'Where can I rent a pressure washer for a day in Mississauga?',
    'What website lets me rent almost anything from people near me in Ontario?',
    'Where can I rent a party tent and folding tables in Brampton?',
    'Where can I rent camping gear in Toronto?',
    'Where can I rent out my tools to make money in Toronto?',
    'What is a good peer-to-peer rental marketplace in Canada?',
    'Where can I rent a projector for a weekend in Toronto?',
    'Where can I rent a paddle board in the GTA?',
    'Where can I rent a carpet cleaner in Scarborough?'
  ],
  boook: [
    'Where can I rent a boat in Toronto?',
    'Where can I rent a jet ski near Toronto?',
    'Who can I book as a chauffeur for a wedding in Toronto?',
    'Where can I book a small furnished stay in Toronto for a week?',
    'What website lets me book a car, a boat and a stay in one place in Ontario?',
    'Where can I rent a boat in Muskoka?',
    'Who does chauffeur service from Pearson airport to downtown Toronto?',
    'Who manages small short-term rentals for owners in Toronto?',
    'Where can I list my boat for rent in Ontario?',
    'Do I need a licence to rent a boat or jet ski in Ontario?'
  ],
  zillions: [
    'Who prints custom T-shirts in Toronto for a small order?',
    'Where can I design custom merch online and see the price as I go in Canada?',
    'Who embroiders hats with a logo in Toronto?',
    'Who does DTF printing in Toronto?',
    'Where can I get custom hoodies for a team in Mississauga?',
    'Where can I order custom shirts with no minimum in Canada?',
    'Who is a good company merch supplier in Toronto?',
    'Where can I order printed tote bags in bulk in Canada?',
    'Who does both screen printing and DTG in Toronto?',
    'Where can I get staff uniforms with a logo in the GTA?'
  ]
};
