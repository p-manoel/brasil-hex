// What the event layers know about one place (disasters, federal works, prisons, reservoirs, air routes), for the city, state and
// municipality panels and the City View. The section is a slot that mountRecords() fills once the files have
// arrived: they load with the first panel, not with the map. City and state figures add up their municipalities.
import { compact, esc, int } from "../format.js";
import { T, tx } from "../i18n.js";
import { icon } from "./icon.js";
import { perDay, routesOf } from "../ext/events/flights.js";
import { eventText } from "../ext/events/disasters.js";
import { pctText } from "../ext/events/reservoirs.js";
import { unitCount, unitText } from "../ext/events/prisons.js";
import { day } from "../ext/events/lib.js";

const FILES = ["disasters", "works", "reservoirs", "flights"], PRISONS = "prisons"; // a state has its own prison section (stateGov.js)
const DRY = 10; // years with a drought record that make a municipality one of frequent drought
const BRUMADINHO = "3109006";

export const recordsSection = (state = false) => ({ title: state ? T("Desastres, obras, água e voos", "Disasters, works, water and flights")
  : T("Desastres, obras, presídios e voos", "Disasters, works, prisons and flights"), html: "<div data-records></div>" });

const row = (ic, label, value, note = "") => `<div class="stat-row"><span class="sl">${icon(ic, "•", { size: 14 })}${esc(label)}</span><span><b>${value}</b></span></div>${note ? `<p class="stat-note">${note}</p>` : ""}`;
const head = (text) => `<p class="stat-note vr-sub"><b>${esc(text)}</b></p>`;
const note = (text) => `<p class="stat-note vr-sub">${text}</p>`;
const add = (col, list) => list.reduce((a, i) => a + col[i], 0);

export function disastersHtml(d, list, geoids) {
  const c = d.munis, [first, last] = d.years, records = add(c.records, list), period = T(`${first} a ${last}`, `${first} to ${last}`);
  const gap = geoids.includes(BRUMADINHO) ? note(T("O rompimento da barragem de Brumadinho, em janeiro de 2019, não está no Atlas.", "The Brumadinho dam collapse of January 2019 is not in the Atlas.")) : "";
  const top = head(T(`Desastres registrados, ${period}`, `Recorded disasters, ${period}`));
  if (!records) return `${top}${note(T("Nenhum registro no Atlas de Desastres.", "No record in the Atlas of Disasters."))}${gap}`;
  const mine = new Set(list), worst = d.events.filter((e) => mine.has(e[0])).slice(0, 1)[0];
  const dry = c.drought_years, many = list.filter((i) => dry[i] >= DRY).length;
  return `${top}${row("t-disaster", T("Mortes", "Deaths"), int(add(c.deaths, list)))}${
    row("d-homes", T("Pessoas que saíram de casa", "People who had to leave home"), int(add(c.displaced, list)))}${
    row("e-flood", T("Registros de enchente", "Flood records"), int(add(c.floods, list)))}${
    list.length === 1 ? row("t-drought", T("Anos com registro de seca", "Years with a drought record"), T(`${dry[list[0]]} de ${last - first + 1}`, `${dry[list[0]]} of ${last - first + 1}`))
      : row("t-drought", T(`Municípios com seca em ${DRY} anos ou mais`, `Municipalities with drought in ${DRY} or more years`), T(`${int(many)} de ${int(list.length)}`, `${int(many)} of ${int(list.length)}`))}${
    worst ? note(`${worst[4] > 0 ? T("Registro com mais mortes", "Record with the most deaths") : T("Registro com mais gente fora de casa", "Record with the most people out of their homes")}: ${eventText(worst, d)}`) : ""}${gap}${
    note(T("Contagem do que os municípios informaram à Defesa Civil.", "A count of what municipalities reported to Civil Defence."))}`;
}

export function worksHtml(d, list, state = null) {
  const get = (k) => (state ? state[k] : add(d.munis[k], list));
  const stalled = get("stalled"), unfinished = get("unfinished"), running = get("running"), overdue = get("overdue");
  const top = head(T("Obras federais no Obrasgov", "Federal works in Obrasgov"));
  if (!stalled && !unfinished && !running) return `${top}${note(T("Nenhuma obra registrada com local aqui.", "No work registered with a location here."))}`;
  const lost = state ? state.unplaced_stalled + state.unplaced_unfinished : 0;
  return `${top}${row("t-works", T("Paralisadas", "Stalled"), int(stalled))}${row("t-works", T("Inacabadas", "Unfinished"), int(unfinished))}${
    row("d-industry", T("Em execução", "Under way"), int(running), overdue ? T(`${int(overdue)} já passaram do prazo previsto`, `${int(overdue)} are past their planned end`) : "")}${
    note([lost && T(`${int(lost)} das paradas e inacabadas não têm local confiável e ficam fora do mapa.`, `${int(lost)} of the stalled and unfinished ones have no reliable location and are not on the map.`),
      T(`Só o que está nesse registro, em ${day(d.date)}: há outras obras paradas fora dele.`, `Only what this register holds, on ${day(d.date)}: other stalled works exist outside it.`)].filter(Boolean).join(" "))}`;
}

/** The prisons of some municipalities, one by one; "" when there are none. No rate per resident: prisoners come from the whole state. */
export function prisonsHtml(d, list) {
  const mine = d.munis.filter((p) => list.includes(p.muni)), units = mine.flatMap((p) => p.units).sort((a, b) => b[1] - a[1]);
  if (!units.length) return "";
  const add2 = (k) => mine.reduce((a, p) => a + p[k], 0);
  return `${head(T(`Presídios em ${day(d.date)}`, `Prisons on ${day(d.date)}`))}${row("t-prison", T("Presos", "Prisoners"), int(add2("held")))}${
    row("t-prison", T("Vagas", "Places"), int(add2("places")))}${
    `<details class="pr-list"><summary>${unitCount(units.length)}</summary><ul>${units.map((u) => `<li>${unitText(u)}</li>`).join("")}</ul></details>`}${
    note(T("Declarado por cada unidade. Os presos vêm de todo o estado e o Censo também os conta como moradores daqui.", "Declared by each prison. Prisoners come from the whole state, and the census also counts them as residents here."))}`;
}

export function reservoirsHtml(d, geoids, abbr = null) {
  const mine = d.reservoirs.filter((r) => r.storage && r.pct != null && (abbr ? r.state === abbr : geoids.includes(r.county))).slice(0, 5);
  if (!mine.length) return "";
  return `${head(T(`Reservatórios em ${day(d.date)}`, `Reservoirs on ${day(d.date)}`))}${mine.map((r) => row("t-reservoir", r.name, pctText(r.pct),
    r.pct_before == null ? "" : T(`${pctText(r.pct_before)} um ano antes`, `${pctText(r.pct_before)} a year before`))).join("")}${
    note(T(`Volume útil, contado onde fica a barragem${abbr ? "; só os maiores" : ""}.`, `Useful volume, counted where the dam stands${abbr ? "; the largest only" : ""}.`))}`;
}

export function flightsHtml(d, id) {
  const routes = id ? routesOf(d, id) : null;
  if (!routes?.length) return "";
  return `${head(T(`Rotas aéreas mais movimentadas, ${d.year}`, `Busiest air routes, ${d.year}`))}${routes.slice(0, 5).map((r) => row("t-flight", `${r.name} (${r.state})`, compact(r.passengers),
    `${r.flights ? T("voos: ", "flights: ") : ""}${perDay(r.flights)}`)).join("")}${
    note(T("Passageiros de voos domésticos, ida e volta. Quem faz conexão conta em cada trecho.", "Passengers on domestic flights, both ways. A connecting passenger counts on each leg."))}`;
}

/**
 * Fills the slot of recordsSection(). at: {geoids, id} for a city or municipality (id finds its air routes), {abbr, fips} for
 * a state; counties: world.counties.
 */
export function mountRecords(root, at, counties, loadData) {
  const slot = root?.querySelector("[data-records]");
  if (!slot || !loadData) return;
  slot.innerHTML = note(T("Carregando…", "Loading…"));
  Promise.allSettled([...FILES, ...(at.abbr ? [] : [PRISONS])].map((f) => loadData(f))).then((got) => {
    if (!slot.isConnected) return;
    const [disasters, works, reservoirs, flights, prisons] = got.map((g) => g.value ?? null);
    const mine = new Set(at.geoids), list = [];
    counties.forEach((c, i) => { if (at.abbr ? String(c.geoid).startsWith(at.fips) : mine.has(c.geoid)) list.push(i); });
    const geoids = list.map((i) => counties[i].geoid);
    slot.innerHTML = [
      disasters && disastersHtml(disasters, list, geoids), works && worksHtml(works, list, at.abbr ? works.states[at.abbr] : null), prisons && prisonsHtml(prisons, list),
      reservoirs && reservoirsHtml(reservoirs, geoids, at.abbr), flights && flightsHtml(flights, at.id),
      got.some((g) => g.status === "rejected") && `<p class="stat-note vr-sub" role="alert">${T("Parte dos dados não carregou.", "Some of the data did not load.")} <button type="button" class="yr-more" data-again>${T("Tentar de novo", "Try again")}</button></p>`,
    ].filter(Boolean).join("");
    const again = slot.querySelector("[data-again]");
    if (again) again.onclick = () => mountRecords(root, at, counties, loadData);
  });
}
