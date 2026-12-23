/**
 * Localised alt texts for the editorial photographs. The English text stays in the
 * page code (and is returned unchanged for EN); ES / RO descriptions are looked up here.
 * Purely decorative images keep alt="" and do not go through this map.
 */
const ALTS: Record<string, { es: string; ro: string }> = {
  "Unbranded curtainsider truck on a European motorway at blue hour.": {
    es: "Camión con semirremolque de lona sin logotipos en una autopista europea a la hora azul.",
    ro: "Camion cu semiremorcă cu prelată, fără sigle, pe o autostradă europeană la ora albastră.",
  },
  "Unbranded curtainsider truck travelling along a European motorway at blue hour.": {
    es: "Camión con semirremolque de lona sin logotipos circulando por una autopista europea a la hora azul.",
    ro: "Camion cu semiremorcă cu prelată, fără sigle, circulând pe o autostradă europeană la ora albastră.",
  },
  "Semi-trailers backed into the loading docks of a logistics terminal at dusk.": {
    es: "Semirremolques estacionados en los muelles de carga de una terminal logística al anochecer.",
    ro: "Semiremorci parcate la rampele de încărcare ale unui terminal logistic la lăsarea serii.",
  },
  "Aerial view of rows of semi-trailers in a truck yard at night.": {
    es: "Vista aérea de filas de semirremolques en una campa de camiones por la noche.",
    ro: "Vedere aeriană a rândurilor de semiremorci dintr-o parcare de camioane, noaptea.",
  },
  "Close-up of tensioned curtain straps on a semi-trailer parked at a depot in the rain.": {
    es: "Primer plano de las correas tensadas de la lona de un semirremolque estacionado en una base bajo la lluvia.",
    ro: "Prim-plan cu chingile întinse ale prelatei unei semiremorci parcate într-un depou, pe ploaie.",
  },
  "A single articulated truck crossing a motorway viaduct above a misty valley at dawn.": {
    es: "Un camión articulado cruzando un viaducto de autopista sobre un valle con niebla al amanecer.",
    ro: "Un camion articulat traversând un viaduct de autostradă deasupra unei văi cețoase, în zori.",
  },
  "A single articulated truck crossing a motorway viaduct above a misty alpine valley at blue hour.": {
    es: "Un camión articulado cruzando un viaducto de autopista sobre un valle alpino con niebla a la hora azul.",
    ro: "Un camion articulat traversând un viaduct de autostradă deasupra unei văi alpine cețoase, la ora albastră.",
  },
  "Curtainsider semi-trailer with its side curtain open at a loading bay.": {
    es: "Semirremolque de lona con la cortina lateral abierta en un muelle de carga.",
    ro: "Semiremorcă cu prelată, cu prelata laterală deschisă la o rampă de încărcare.",
  },
  "Refrigerated semi-trailer with a front-mounted cooling unit, parked at night.": {
    es: "Semirremolque frigorífico con el equipo de frío en la parte delantera, estacionado de noche.",
    ro: "Semiremorcă frigorifică cu agregatul de răcire montat în față, parcată noaptea.",
  },
  "Mega trailer with low chassis and increased internal height at a logistics yard.": {
    es: "Semirremolque mega de chasis bajo y mayor altura interior en una campa logística.",
    ro: "Semiremorcă mega cu șasiu coborât și înălțime interioară mărită, într-o curte logistică.",
  },
  "Aerial long exposure of a motorway interchange at night, light trails crossing on several levels.": {
    es: "Fotografía aérea de larga exposición de un nudo de autopistas de noche, con estelas de luz que se cruzan a varios niveles.",
    ro: "Fotografie aeriană cu expunere lungă a unui nod rutier de autostrăzi noaptea, cu dâre de lumină care se încrucișează pe mai multe niveluri.",
  },
  "Overhead night view of semi-trailers parked in ordered rows at a truck yard.": {
    es: "Vista cenital nocturna de semirremolques estacionados en filas ordenadas en una campa de camiones.",
    ro: "Vedere de sus, noaptea, a semiremorcilor parcate în rânduri ordonate într-o parcare de camioane.",
  },
  "Row of semi-trailers backed into the loading docks of a logistics terminal on a wet evening.": {
    es: "Hilera de semirremolques estacionados en los muelles de carga de una terminal logística en una tarde lluviosa.",
    ro: "Un șir de semiremorci parcate la rampele de încărcare ale unui terminal logistic, într-o seară ploioasă.",
  },
  "Rain-soaked curtainsider trailer with tensioned straps, lit by the lamps of a depot at night.": {
    es: "Semirremolque de lona empapado por la lluvia, con las correas tensadas, iluminado por las farolas de una base por la noche.",
    ro: "Semiremorcă cu prelată udă de ploaie, cu chingile întinse, luminată de lămpile unui depou noaptea.",
  },
  "White curtainsider truck parked on a wet, floodlit yard at dusk.": {
    es: "Camión blanco con semirremolque de lona estacionado en una campa mojada e iluminada al anochecer.",
    ro: "Camion alb cu semiremorcă cu prelată, parcat într-o curte udă și luminată de reflectoare, la lăsarea serii.",
  },
};

export function altFor(locale: string, en: string): string {
  if (locale !== "es" && locale !== "ro") return en;
  return ALTS[en]?.[locale] ?? en;
}
