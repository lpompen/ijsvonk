// Vaste spelwaarden (spec §3). Eenheden: meters en seconden; trek in ontwerp-pt.
export const TIK = 1 / 60;

export const I = Object.freeze({
  maxStappen: 5,
  schilden: 3,
  trekMin: 24,
  trekVol: 120,
  basisSnelheid: 10,
  snelheidPerGebied: 2.5,
  lijn: 3,
  stuurStappen: 18,
  sprongDuur: 1.0,
  sprongTop: 2.0,
  schansDuur: 1.6,
  schansTop: 4.5,
  schansLip: 1.2,
  schansAanloop: 5,
  saltoDuur: 0.7,
  balkHoogte: 0.72,
  blokHoogte: 1.2,
  blokBreedte: 1.0,
  wagenBreedte: 1.0,
  uitslagStappen: 60,
  turboStappen: 96, // 1,6 s
  turboExtra: 0.45, // 45% sneller
  turboBreedte: 1.4, // m naast het midden van de strook
});

export const basis = (g) => I.basisSnelheid + I.snelheidPerGebied * g;
