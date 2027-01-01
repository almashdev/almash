import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { FLEET_CREDIT } from "./source.js";
/**
 * REQ-104: the CarmaCars cars on a brand page. Server component; the brand passes the cars from fetchFleet. Every card says
 * "Booked through CarmaCars.ca" and its button goes to the car on carmacars.ca (the address already carries the ref tag).
 * Style with --fs-* variables in fleet-source.css.
 */
export function FleetCars({ cars, heading, intro }) {
    if (!cars.length)
        return null;
    return (_jsxs("section", { className: "fs", "aria-label": heading ?? 'Cars', children: [heading ? _jsx("h2", { className: "fs__h", children: heading }) : null, intro ? _jsx("p", { className: "fs__intro", children: intro }) : null, _jsx("ul", { className: "fs__grid", children: cars.map((c) => (_jsxs("li", { className: "fs__card", children: [c.photo ? _jsx("img", { className: "fs__img", src: c.photo, alt: c.photo_alt ?? c.name, loading: "lazy", width: 640, height: 400 }) : null, _jsxs("div", { className: "fs__body", children: [_jsx("h3", { className: "fs__name", children: c.name }), _jsx("p", { className: "fs__facts", children: [c.seats ? `${c.seats} seats` : null, c.transmission, c.fuel, c.area].filter(Boolean).join(' · ') }), _jsxs("p", { className: "fs__price", children: [_jsxs("strong", { children: ["$", c.daily_cad] }), " a day"] }), _jsx("p", { className: "fs__credit", children: FLEET_CREDIT }), _jsx("a", { className: "fs__btn", href: c.book_url, rel: "noopener", children: "See this car on CarmaCars.ca" })] })] }, c.id))) })] }));
}
