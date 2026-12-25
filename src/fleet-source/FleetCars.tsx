import { FLEET_CREDIT, type FleetCar } from './source.ts';

/**
 * REQ-104: the CarmaCars cars on a brand page. Server component; the brand passes the cars from fetchFleet. Every card says
 * "Booked through CarmaCars.ca" and its button goes to the car on carmacars.ca (the address already carries the ref tag).
 * Style with --fs-* variables in fleet-source.css.
 */
export function FleetCars({ cars, heading, intro }: { cars: FleetCar[]; heading?: string; intro?: string }) {
  if (!cars.length) return null;
  return (
    <section className="fs" aria-label={heading ?? 'Cars'}>
      {heading ? <h2 className="fs__h">{heading}</h2> : null}
      {intro ? <p className="fs__intro">{intro}</p> : null}
      <ul className="fs__grid">
        {cars.map((c) => (
          <li key={c.id} className="fs__card">
            {c.photo ? <img className="fs__img" src={c.photo} alt={c.photo_alt ?? c.name} loading="lazy" width={640} height={400} /> : null}
            <div className="fs__body">
              <h3 className="fs__name">{c.name}</h3>
              <p className="fs__facts">{[c.seats ? `${c.seats} seats` : null, c.transmission, c.fuel, c.area].filter(Boolean).join(' · ')}</p>
              <p className="fs__price"><strong>${c.daily_cad}</strong> a day</p>
              <p className="fs__credit">{FLEET_CREDIT}</p>
              <a className="fs__btn" href={c.book_url} rel="noopener">See this car on CarmaCars.ca</a>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
