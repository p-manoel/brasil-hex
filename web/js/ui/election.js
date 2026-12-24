// Elections in the municipality, city and state panels and in the City View. The 2026 runoff is in the files loaded at the start; every
// other office comes from votes-<uf>.json, loaded when a panel of that state opens (mountVotes).
import { esc, int, pct } from "../format.js";
import { T, tx } from "../i18n.js";
import { statRow } from "./infoPanel.js";

const share = (a, b) => (a != null && b > 0 ? a / b : null);
const sum = (e) => Object.values(e.votes).reduce((a, v) => a + v, 0);
const day = (iso) => { const [y, m, d] = iso.split("-"); return T(`${d}/${m}/${y}`, `${y}-${m}-${d}`); };
const line = (label, text, note = "") => `<div class="stat-row"><span class="sl">${esc(label)}</span><span>${text}</span></div>${note ? `<p class="stat-note">${esc(note)}</p>` : ""}`;
const who = (name, party) => `<b>${esc(name)}</b> <span class="cmp">${esc(party)}</span>`;

const REGULAR = /^2024-10-/; // the ordinary municipal election; any other date is a by-election
const byElection = (date) => (REGULAR.test(date) ? "" : T(`Eleição suplementar de ${day(date)}`, `By-election of ${day(date)}`));

/** The last mayor elected. m: `mayor` of votes-<uf>.json, or none when TSE's file has nobody elected. place: named when the panel is about more than one municipality. */
export function mayorLine(m, place = "") {
  const label = place ? T(`Prefeitura de ${place}`, `Mayor of ${place}`) : T("Prefeitura", "Mayor");
  const won = m?.votes.find((v) => v[3]);
  if (!won) return line(label, `<b>${T("sem eleito no arquivo do TSE", "nobody elected in TSE's file")}</b>`);
  return line(label, who(won[0], won[1]), byElection(m.date));
}
/** Brasília and Fernando de Noronha elect no mayor. */
export const hasMayor = (geoid) => !["5300108", "2605459"].includes(String(geoid));
export const governorLine = (g) => (g ? line(T("Governo, 2027 a 2030", "Governor, 2027 to 2030"), who(g.name, g.party)) : "");

/**
 * A panel section, or null when the place has no votes. mountVotes() fills its two empty slots.
 * e: {voters, turnout, votes: {ballot number: votes}} of the place; nation: nation.json; office: HTML of a line above.
 */
export function electionSection(e, nation, office = "") {
  const n = nation.nation.election, list = nation.candidates;
  if (!e || !n || !list || !e.turnout || Object.values(e.votes).some((v) => v == null)) return null;
  const valid = sum(e), all = sum(n);
  const rows = [...list].sort((a, b) => e.votes[b.number] - e.votes[a.number]);
  return {
    title: T("Eleições", "Elections"),
    html: `${office}<div data-mayor></div>
      <p class="stat-note" style="margin:8px 0 2px"><b>${T(`Presidente, 2º turno de ${n.year}`, `President, ${n.year} runoff`)}</b></p>
      <div class="vote-bar" aria-hidden="true">${list.map((c) => `<i style="flex:${e.votes[c.number]};background:${esc(c.color)}"></i>`).join("")}</div>
      ${rows.map((c) => `<div class="vote-row" style="--c:${esc(c.color)}">${statRow(null, "", `${c.name} (${c.party})`, share(e.votes[c.number], valid), share(n.votes[c.number], all), pct, null)}</div>`).join("")}
      ${statRow("l-turnout", "✅", T("Comparecimento", "Turnout"), share(e.turnout, e.voters), share(n.turnout, n.voters), pct, null)}
      ${statRow(null, "", T("Brancos e nulos", "Blank and spoiled"), share(e.turnout - valid, e.turnout), share(n.turnout - all, n.turnout), pct, null)}
      <p class="stat-note" style="margin:6px 0 0">${T("Candidatos em % dos votos válidos. O total do Brasil inclui o voto no exterior.", "Candidates as % of valid votes. Brazil's total includes votes cast abroad.")}</p>
      <div data-votes></div>`,
  };
}

// --- every other office ---------------------------------------------------------------------------------------------

const WON = () => ` <span class="won">${T("eleito(a)", "elected")}</span>`;
/** One line of a ranking. value: HTML on the right; part: 0..1, the bar's length. */
const row = (name, party, value, part, won = false) => `<div class="vr"><span class="vr-n">${esc(name)}${party ? ` <span class="cmp">${esc(party)}</span>` : ""}${won ? WON() : ""}</span>
  <span class="vr-v">${value}</span><i style="width:${Math.round(1000 * Math.min(1, part || 0)) / 10}%"></i></div>`;
const sub = (text) => `<p class="stat-note vr-sub"><b>${esc(text)}</b></p>`;
const note = (text) => `<p class="stat-note vr-sub">${esc(text)}</p>`;
/** A closed block whose heading already gives the answer. */
const block = (label, lead, body) => `<details class="votes"><summary><span>${esc(label)}</span><span class="vr-lead">${lead}</span></summary>${body}</details>`;
const cut = (rows, valid) => { // what the rows leave out
  const rest = valid - rows.reduce((a, r) => a + r[r.length === 2 ? 1 : 2], 0);
  return rest > 0 ? note(T(`Os demais somam ${pct(rest / valid)}.`, `The rest add up to ${pct(rest / valid)}.`)) : "";
};
const seats = (n) => `${int(n)} ${n === 1 ? T("cadeira", "seat") : T("cadeiras", "seats")}`;

/**
 * The blocks of a place. p: an entry of `state`, `cities` or `munis`; file: votes-<uf>.json; nation: nation.json.
 * kind: "state", "city" (several municipalities) or "muni"; local: {mayor, council, name} of the municipality whose council is shown.
 */
export function votesHtml(p, file, nation, kind, local = null) {
  const people = file.people, out = [], df = file.uf === "DF";
  const race = ([valid, rows]) => rows.map(([i, v]) => row(people[i][0], people[i][1], `<b>${pct(v / valid)}</b>`, v / valid, !!people[i][2])).join("") + cut(rows, valid);
  const first = ([valid, rows]) => (rows.length ? `${who(...people[rows[0][0]])} ${pct(rows[0][1] / valid, 0)}` : "");

  const names = new Map((nation.congress?.first_round || []).map(([k, name, party]) => [k, [name, party]]));
  if (p.pres1?.[0] && names.size) {
    const [valid, rows] = p.pres1, of = (k) => names.get(k) || [k, ""];
    out.push(block(T("Presidente, 1º turno", "President, first round"), `${who(...of(rows[0][0]))} ${pct(rows[0][1] / valid, 0)}`,
      rows.map(([k, v]) => row(...of(k), `<b>${pct(v / valid)}</b>`, v / valid)).join("") + cut(rows, valid)));
  }
  const gov = p.gov2 || p.gov1;
  if (gov) out.push(block(T("Governador", "Governor"), first(gov),
    (p.gov2 ? sub(T("2º turno", "Runoff")) + race(p.gov2) + sub(T("1º turno", "First round")) : "") + race(p.gov1)));
  if (p.sen) {
    out.push(block(T("Senador", "Senator"), first(p.sen),
      race(p.sen) + note(T("Cada eleitor podia votar em dois nomes. As parcelas são do total de votos válidos.", "Each voter could choose two names. Shares are of all valid votes."))));
  }
  for (const k of ["fed", "loc"]) {
    const parties = p[`${k}_parties`];
    if (!parties?.length) continue;
    const [valid, rows] = p[k], label = k === "fed" ? T("Deputado federal", "Federal deputy") : df ? T("Deputado distrital", "District deputy") : T("Deputado estadual", "State deputy");
    const byParty = parties.filter((x) => kind !== "state" || x[2] > 0);
    out.push(block(label, kind === "state" ? T(`<b>${rows.length}</b> eleitos`, `<b>${rows.length}</b> elected`) : `<b>${esc(parties[0][0])}</b> ${pct(parties[0][1] / valid, 0)}`,
      sub(kind === "state" ? T("Cadeiras e votos por partido", "Seats and votes by party") : T("Partidos mais votados", "Leading parties"))
      + byParty.map((x) => row(x[0], "", `${x[2] ? `<b>${seats(x[2])}</b> · ` : ""}${pct(x[1] / valid)}`, x[1] / valid)).join("") + cut(byParty.map((x) => [x[0], x[1]]), valid)
      + (rows.length ? sub(kind === "state" ? T("Eleitos, por votos", "Elected, by votes") : T("Candidatos mais votados aqui", "Most voted candidates here"))
        + rows.map(([i, v]) => row(people[i][0], people[i][1], kind === "state" ? int(v) : `${int(v)} · <b>${pct(v / valid)}</b>`, kind === "state" ? 0 : v / valid, kind !== "state" && !!people[i][2])).join("") : "")));
  }
  if (local?.mayor) {
    const m = local.mayor, won = m.votes.find((v) => v[3]);
    out.push(block(kind === "city" ? T(`Prefeitura de ${local.name}`, `Mayor of ${local.name}`) : T("Prefeitura", "Mayor"), `${who(won[0], won[1])} ${pct(won[2] / m.valid, 0)}`,
      sub(`${m.round === 2 ? T("2º turno", "Runoff") : T("1º turno", "First round")}, ${day(m.date)}`)
      + m.votes.map((v) => row(v[0], v[1], `<b>${pct(v[2] / m.valid)}</b>`, v[2] / m.valid, !!v[3])).join("") + cut(m.votes, m.valid)));
  }
  if (local?.council) {
    const c = local.council, by = new Map();
    for (const [, party] of c.elected) by.set(party, (by.get(party) || 0) + 1);
    out.push(block(kind === "city" ? T(`Câmara de ${local.name}`, `Council of ${local.name}`) : T("Câmara Municipal", "City council"), T(`<b>${c.elected.length}</b> eleitos`, `<b>${c.elected.length}</b> elected`),
      note([...by].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([k, n]) => `${k} ${n}`).join(" · "))
      + c.elected.map(([name, party, v]) => row(name, party, int(v), 0)).join("") + (byElection(c.date) ? note(byElection(c.date)) : "")));
  }
  const more = kind === "city" ? T("Cada município elege a própria prefeitura e câmara: abra um município para ver as dele.", "Each municipality elects its own mayor and council: open one to see them.") : "";
  const split = kind === "city" && !gov ? T("A cidade ocupa mais de um estado, cada um com seus candidatos: governador, senador e deputado estadual aparecem em cada município.",
    "The city lies in more than one state, each with its own candidates: governor, senator and state deputy are shown in each municipality.") : "";
  return out.join("") + [split, more].filter(Boolean).map(note).join("") + (kind === "state" ? "" : note(T("Para governador, senador e deputado, “eleito(a)” quer dizer no estado inteiro.", "For governor, senator and deputy, “elected” means in the whole state.")));
}

/** The entry of votes-<uf>.json for a panel, and how to show it. A city has the code of its main municipality, so the panel must say which it is. */
export function placeOf(file, at) {
  if (at.kind === "state") return { kind: "state", p: file?.state };
  const city = at.kind === "city" ? file?.cities[at.id] : null;
  return { kind: city ? "city" : "muni", p: city || file?.munis[at.id] };
}

/**
 * Fills the empty slots of an electionSection inside `root` when the state's file arrives.
 * at: {kind: "state"}, or {kind: "city" | "muni", id, name}: the code and the name of the (main) municipality.
 */
export function mountVotes(root, uf, at, nation, loadData) {
  const slot = root?.querySelector("[data-votes]"), mayor = root?.querySelector("[data-mayor]");
  if (!slot || !loadData) return;
  slot.innerHTML = `<p class="stat-note vr-sub">${T("Carregando os outros cargos…", "Loading the other offices…")}</p>`;
  loadData(`votes-${uf.toLowerCase()}`).then((file) => {
    if (!slot.isConnected) return;
    const { kind, p } = placeOf(file, at), muni = file?.munis[at.id];
    if (!p) { slot.innerHTML = ""; return; }
    if (kind !== "state" && hasMayor(at.id)) mayor.innerHTML = mayorLine(muni?.mayor, kind === "city" ? at.name : "");
    slot.innerHTML = `${votesHtml(p, file, nation, kind, kind === "state" ? null : { mayor: muni?.mayor, council: muni?.council, name: at.name })}
      <p class="stat-note vr-sub">TSE. ${esc(tx(file, "vintage"))}.</p>`;
  }, () => {
    if (!slot.isConnected) return;
    slot.innerHTML = `<p class="stat-note vr-sub" role="alert">${T("Não foi possível carregar os outros cargos.", "Could not load the other offices.")} <button type="button" class="yr-more">${T("Tentar de novo", "Try again")}</button></p>`;
    slot.querySelector("button").onclick = () => mountVotes(root, uf, at, nation, loadData);
  });
}
