export const SLEEEN = Object.freeze([
  ['start', 'Startslee', 0, '#236bbd', '#ff923e'],
  ['komeet', 'Komeet', 12, '#ed7132', '#ffed91'],
  ['haai', 'Haai', 24, '#327f91', '#d2f5fc'],
  ['vlam', 'Vlam', 36, '#d93832', '#ffc042'],
  ['lynx', 'Lynx', 46, '#e9bc62', '#302e45'],
  ['poolster', 'Poolster', 57, '#e1f4fc', '#48cdbb'],
].map(([id, naam, prijs, kleur, accent]) => Object.freeze({ id, naam, prijs, kleur, accent, vorm: id })));

export function koop(data, id) {
  const slee = SLEEEN.find(s => s.id === id);
  if (!slee) return { data, melding: 'onbekend' };
  if (data.bezit.includes(id)) return { data, melding: 'al-in-bezit' };
  const geld = data.records.reduce((a, b) => a + b, 0) - SLEEEN.filter(s => data.bezit.includes(s.id)).reduce((a, s) => a + s.prijs, 0);
  if (geld < slee.prijs) return { data, melding: 'te-weinig' };
  return { data: { ...data, bezit: [...data.bezit, id], actief: id }, melding: 'ok' };
}

export function kies(data, id) {
  return SLEEEN.some(s => s.id === id) && data.bezit.includes(id) ? { ...data, actief: id } : data;
}
