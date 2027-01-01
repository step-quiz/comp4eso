// ═══════════════════════════════════════════════════════════════════════
// js/informe-word.js — Els informes en un document de Word, un per full.
//
// Un .docx és un ZIP amb fitxers XML. Les mides van en vintens de punt
// (twips) i les de la lletra, en mitjos punts.
// ═══════════════════════════════════════════════════════════════════════

import { TARONJA } from './informe.js';
import { fesZip } from './zip.js';

const TIPUS = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const RELS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const OFICI = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const AMPLE = 9638; // el d'un A4 amb marges de 2 cm

const net = (text) =>
  String(text).replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
  );
const hex = (color) => color.replace('#', '').toUpperCase();
const fonsDe = (color) =>
  color ? `<w:shd w:val="clear" w:color="auto" w:fill="${hex(color)}"/>` : '';

const lletra = ({ mida = 22, negreta = false, cursiva = false, color = '#222222' }) =>
  `<w:rPr>${negreta ? '<w:b/>' : ''}${cursiva ? '<w:i/>' : ''}<w:color w:val="${hex(color)}"/><w:sz w:val="${mida}"/><w:szCs w:val="${mida}"/></w:rPr>`;

/** Un paràgraf. salt: si comença un full nou. */
function paragraf(text, { abans = 0, despres = 0, centre, marge = 0, salt, ...com } = {}) {
  return `<w:p><w:pPr>${salt ? '<w:pageBreakBefore/>' : ''}<w:spacing w:before="${abans}" w:after="${despres}"/>${marge ? `<w:ind w:left="${marge}"/>` : ''}${centre ? '<w:jc w:val="center"/>' : ''}</w:pPr><w:r>${lletra(com)}<w:t xml:space="preserve">${net(text)}</w:t></w:r></w:p>`;
}

const vora = (on, { val = 'single', gruix = 4, color = '#cccccc' }) =>
  `<w:${on} w:val="${val}" w:sz="${gruix}" w:space="0" w:color="${hex(color)}"/>`;

/** Una casella. vores: { top, left, bottom, right }; les que no hi són, no es dibuixen. */
function casella(dins, { ample, fons, vores = {}, alt = 'center', marge = [90, 140] }) {
  const V = ['top', 'left', 'bottom', 'right'].filter((on) => vores[on]);
  return `<w:tc><w:tcPr><w:tcW w:w="${ample}" w:type="dxa"/><w:tcBorders>${V.map((on) => vora(on, vores[on])).join('')}</w:tcBorders>${fonsDe(fons)}<w:tcMar><w:top w:w="${marge[0]}" w:type="dxa"/><w:left w:w="${marge[1]}" w:type="dxa"/><w:bottom w:w="${marge[0]}" w:type="dxa"/><w:right w:w="${marge[1]}" w:type="dxa"/></w:tcMar><w:vAlign w:val="${alt}"/></w:tcPr>${dins}</w:tc>`;
}
const taula = (amples, files, marge = 0) =>
  `<w:tbl><w:tblPr><w:tblW w:w="${amples.reduce((a, b) => a + b)}" w:type="dxa"/><w:tblInd w:w="${marge}" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${amples.map((a) => `<w:gridCol w:w="${a}"/>`).join('')}</w:tblGrid>${files.join('')}</w:tbl>`;
const fila = (caselles, propietats = '<w:cantSplit/>') =>
  `<w:tr><w:trPr>${propietats}</w:trPr>${caselles.join('')}</w:tr>`;

/** Les quatre franges, amb un punt a la seva. El Word només el pot posar a dalt, al mig o a baix de la casella. */
function grafic({ franges, alt }) {
  const amples = [1000, 3000];
  const on = alt > 0.65 ? 'top' : alt < 0.35 ? 'bottom' : 'center';
  const NEGRE = { gruix: 8, color: '#000000' };
  const PUNTS = { val: 'dashed', gruix: 6, color: '#777777' };
  const files = franges.map(({ nom, seva }, i) =>
    fila(
      [
        casella(paragraf(seva ? '●' : '', { mida: 36, color: TARONJA, centre: true }), {
          ample: amples[0],
          alt: on,
          marge: [30, 60],
          vores: {
            top: i ? PUNTS : NEGRE,
            left: NEGRE,
            bottom: i === franges.length - 1 ? NEGRE : PUNTS,
            right: NEGRE,
          },
        }),
        casella(paragraf(nom, { mida: 24, negreta: seva, marge: 40 }), { ample: amples[1] }),
      ],
      '<w:cantSplit/><w:trHeight w:val="860" w:hRule="exact"/>',
    ),
  );
  return taula(amples, files, 800);
}

function habilitats({ taula: { columnes, files }, color }) {
  const amples = [5400, 1900, AMPLE - 7300];
  const totes = { top: {}, left: {}, bottom: {}, right: {} };
  const cap = columnes.map((text, i) =>
    casella(paragraf(text, { mida: 21, negreta: true, color: '#ffffff', centre: i > 0 }), {
      ample: amples[i],
      fons: color,
      vores: totes,
    }),
  );
  const F = files.map(({ nom, puntuacio, nivell, baix }, k) =>
    fila(
      [
        [nom, {}],
        [puntuacio, { centre: true, color: '#444444' }],
        [nivell, { centre: true, negreta: true, ...(baix ? { color: '#b32c1f' } : {}) }],
      ].map(([text, com], i) =>
        casella(paragraf(text, { mida: 21, ...com }), {
          ample: amples[i],
          fons: k % 2 ? '#f4f4f6' : '#ffffff',
          vores: totes,
        }),
      ),
    ),
  );
  return taula(amples, [fila(cap, '<w:cantSplit/><w:tblHeader/>'), ...F]);
}

/** Una franja de color de banda a banda, amb els paràgrafs a dins. */
const banda = (color, ...paragrafs) =>
  taula(
    [AMPLE],
    [fila([casella(paragrafs.join(''), { ample: AMPLE, fons: color, marge: [110, 200] })])],
  );

function pagina(I, i) {
  const blanc = { color: '#ffffff', mida: 21 };
  return [
    paragraf('', { mida: 2, salt: i > 0 }),
    banda(
      TARONJA,
      paragraf(I.titol, { ...blanc, mida: 36, negreta: true, despres: 40 }),
      paragraf(I.subtitol, blanc),
      paragraf(I.per, blanc),
    ),
    paragraf(I.salutacio, { negreta: true, abans: 280, despres: 80 }),
    paragraf(I.presentacio, { despres: 240 }),
    paragraf(I.alumne, { mida: 30, negreta: true, color: '#111111', despres: 280 }),
    banda(I.color, paragraf(I.competencia, { ...blanc, negreta: true })),
    paragraf(I.sintesi, { mida: 25, abans: 200, despres: 200 }),
    grafic(I),
    paragraf('', { mida: 14, abans: 120 }),
    habilitats(I),
    I.nota && paragraf(I.nota, { mida: 19, cursiva: true, color: '#b32c1f', abans: 120 }),
    paragraf(I.peu, { mida: 19, color: '#555555', abans: 100 }),
  ]
    .filter(Boolean)
    .join('');
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

/** informes: els que torna informe(). Torna la promesa d'un Blob. */
export function wordDInformes(informes, titol) {
  const cos = informes.map(pagina).join('');
  const TIPUS_WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
  return fesZip(
    [
      [
        '[Content_Types].xml',
        `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${TIPUS_WORD}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${TIPUS_WORD}.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
      ],
      [
        '_rels/.rels',
        `${XML}<Relationships xmlns="${RELS}"><Relationship Id="rId1" Type="${OFICI}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="${RELS}/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
      ],
      [
        'docProps/core.xml',
        `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${net(titol)}</dc:title><dc:language>ca</dc:language></cp:coreProperties>`,
      ],
      [
        'word/_rels/document.xml.rels',
        `${XML}<Relationships xmlns="${RELS}"><Relationship Id="rId1" Type="${OFICI}/styles" Target="styles.xml"/></Relationships>`,
      ],
      [
        'word/styles.xml',
        `${XML}<w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="ca-ES" w:eastAsia="ca-ES" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:before="0" w:after="0" w:line="252" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`,
      ],
      [
        'word/document.xml',
        `${XML}<w:document xmlns:w="${W}"><w:body>${cos}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="850" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`,
      ],
    ],
    TIPUS,
  );
}
