// Mots qui rattachent un titre de presse à un pays (en plus du nom français du pays, ajouté automatiquement).
// Une étoile finale accepte toutes les terminaisons : « ukrain* » couvre ukrainien, ukrainiennes…
export const MOTS = {
  USA: "américain* washington maison-blanche pentagone trump rubio", CAN: 'canad* ottawa carney', MEX: 'mexic* mexique sheinbaum',
  CUB: 'cuba cubain* havane', HTI: 'haïtien* port-au-prince', VEN: 'vénézuel* caracas maduro machado', COL: 'colombien* bogota', ECU: 'équatorien* quito', PER: 'péruvien* lima', BOL: 'bolivien*',
  BRA: 'brésil* lula brasilia bolsonaro', ARG: 'argentin* milei buenos_aires', CHL: 'chilien*', NIC: 'nicaragu*', SLV: 'salvadorien* bukele', GTM: 'guatémalt*', HND: 'hondurien*', PAN: 'panaméen*',
  FRA: 'français* macron élysée matignon', GBR: 'britannique* londres royaume-uni starmer', DEU: 'allemand* berlin merz', ITA: 'italien* meloni rome', ESP: 'espagnol* madrid sanchez', PRT: 'portugais* lisbonne', BEL: 'belge*', NLD: 'néerlandais* la_haye',
  POL: 'polonais* varsovie tusk', UKR: 'ukrain* kiev kyiv zelensky kharkiv odessa donbass zaporijjia', RUS: 'russe* moscou kremlin poutine lavrov', BLR: 'biéloruss* bélarus minsk loukachenko', MDA: 'moldave* chisinau transnistrie', ROU: 'roumain* bucarest', HUN: 'hongrois* budapest orban', BGR: 'bulgare*', GRC: 'grec grecs grecque* athènes', SRB: 'serbe* belgrade vucic', XKX: 'kosovar* pristina', BIH: 'bosni*', FIN: 'finlandais*', SWE: 'suédois*', NOR: 'norvégien*', DNK: 'danois* copenhague', GRL: 'groenland*', EST: 'estonien*', LVA: 'letton*', LTU: 'lituanien*', CHE: 'suisse*', AUT: 'autrichien*', CZE: 'tchèque*', SVK: 'slovaque*',
  TUR: 'turc turcs turque* ankara erdogan istanbul', GEO: 'géorgien* tbilissi', ARM: 'arménien* erevan pachinian', AZE: 'azerbaïdjanais* bakou aliev', ISR: 'israélien* israelien* netanyahu netanyahou tsahal tel-aviv jérusalem eisenkot knesset', PSE: 'palestinien* gaza cisjordanie hamas ramallah', LBN: 'libanais* hezbollah beyrouth', SYR: 'syrien* damas alep charaa', IRQ: 'irakien* bagdad', IRN: 'iranien* téhéran khamenei pezeshkian ormuz', SAU: 'saoudien* riyad', YEM: 'yéménite* houthi* sanaa aden', ARE: 'émirien* émirats abou_dhabi dubaï', QAT: 'qatari* qatarien* doha', KWT: 'koweïtien*', JOR: 'jordanien* amman', OMN: 'omanais* mascate', EGY: 'égyptien* le_caire sissi suez',
  LBY: 'libyen* tripoli haftar', TUN: 'tunisien* saïed', DZA: 'algérien* alger tebboune', MAR: 'marocain* rabat sahara_occidental', MRT: 'mauritanien*', MLI: 'malien* bamako goïta jnim', BFA: 'burkinabè* burkina ouagadougou traoré', NER: 'nigérien* niamey tiani', TCD: 'tchadien* n_djamena', NGA: 'nigérian* abuja tinubu boko_haram', SEN: 'sénégalais* dakar', CIV: 'ivoirien* abidjan ouattara', GIN: 'guinéen* conakry', CMR: 'camerounais* yaoundé biya', CAF: 'centrafricain* centrafrique bangui', COD: 'rdc congolais* kinshasa tshisekedi m23 goma kivu', COG: 'brazzaville', GAB: 'gabonais* libreville', RWA: 'rwandais* kigali kagame', BDI: 'burundais*', UGA: 'ougandais* kampala', KEN: 'kényan* kenyan* nairobi', TZA: 'tanzanien*', ETH: 'éthiopien* addis-abeba tigré abiy', ERI: 'érythréen* asmara', SOM: 'somalien* mogadiscio shebab* chabab* somaliland', DJI: 'djiboutien*', SDN: 'soudanais* khartoum darfour el-fasher kordofan', SSD: 'sud-soudanais* djouba', AGO: 'angolais*', MOZ: 'mozambicain* cabo_delgado', ZAF: 'sud-africain* pretoria ramaphosa', ZWE: 'zimbabwéen*', MDG: 'malgache*',
  AFG: 'afghan* kaboul taliban*', PAK: 'pakistanais* islamabad', IND: 'indien indiens indienne* new_delhi modi', BGD: 'bangladais* dacca', LKA: 'sri-lankais* colombo', NPL: 'népalais* katmandou', CHN: 'chinois* pékin xi_jinping shanghai', TWN: 'taïwan* taiwan* taipei', HKG: 'hongkong* hongkongais*', JPN: 'japonais* tokyo takaichi', KOR: 'sud-coréen* séoul', PRK: 'nord-coréen* pyongyang kim_jong-un', MNG: 'mongol*', VNM: 'vietnam* hanoï', THA: 'thaïlandais* bangkok', KHM: 'cambodgien* phnom_penh', MMR: 'birman* birmanie myanmar naypyidaw rohingya*', LAO: 'laotien*', PHL: 'philippin* manille marcos', IDN: 'indonésien* jakarta prabowo', MYS: 'malaisien*', SGP: 'singapourien*', KAZ: 'kazakh* astana', UZB: 'ouzbek*', KGZ: 'kirghiz*', TJK: 'tadjik*', TKM: 'turkmène*', AUS: 'australien* canberra', NZL: 'néo-zélandais*', NCL: 'nouméa kanak* néo-calédonien*', PNG: 'papou*',
};

const plat = s => s.toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ');
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const bord = src => new RegExp(`(?<![\\p{L}\\d-])(?:${src})(?![\\p{L}\\d])`, 'u');

// Noms trop ambigus ou inclus dans un autre : on impose une forme stricte.
const NOMS = { COD: ['rd congo', 'république démocratique du congo'], COG: ['congo-brazzaville'], MMR: [], GIN: ['guinée'], NER: ['niger'], DOM: ['république dominicaine'], GEO: ['géorgie'], USA: ['états-unis', 'etats-unis'], SMR: [], MUS: ['île maurice'], TCD: ['tchad'], JOR: ['jordanie'], BRT: [], MAF: [], SXM: [], GRD: [], DMA: [], EGY: ['égypte', 'egypte'], ETH: ['éthiopie', 'ethiopie'], ERI: ['érythrée', 'erythrée'], ARE: ['émirats arabes unis'], ECU: ['équateur', 'equateur'], VNM: ['viêt nam', 'vietnam'] };

export function detecteur(infos) {
  const regles = Object.entries(infos).map(([id, i]) => {
    const noms = NOMS[id] || [plat(i.n)];
    const mots = (MOTS[id] || '').split(/\s+/).filter(Boolean).map(m => m.replace(/_/g, ' '));
    const src = [...noms.map(esc), ...mots.map(m => m.endsWith('*') ? esc(m.slice(0, -1)) + '\\p{L}*' : esc(m))];
    return src.length ? [id, bord(src.join('|'))] : null;
  }).filter(Boolean);
  return texte => {
    const t = plat(texte);
    return regles.map(([id, re]) => { const m = re.exec(t); return m && [id, m.index]; }).filter(Boolean)
      // Guinée ≠ Guinée-Bissau, équatoriale ou Papouasie ; Soudan ≠ Soudan du Sud
      .filter(([id, i]) => !(id === 'GIN' && /^guinée(-bissau| équatoriale)/.test(t.slice(i))) && !(id === 'SDN' && /^soudan du sud/.test(t.slice(i)) && !/soudan(?! du sud)|soudanais/.test(t.slice(i + 5))))
      .sort((a, b) => a[1] - b[1]).map(x => x[0]).slice(0, 5);
  };
}
