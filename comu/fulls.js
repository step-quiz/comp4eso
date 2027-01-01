// ═══════════════════════════════════════════════════════════════════════
// comu/fulls.js — Els fulls escanejats que hi ha oberts.
//
// Només viuen a la memòria: no es desen mai. Una feina en guarda la llista
// (nom dels fitxers i nombre de pàgines) i, quan es reprèn, cal tornar-los a
// obrir. El número d'un full compta tots els documents seguits, des de l'1.
//
// D'un full que ha passat pel lector òptic se'n té, a més, la imatge
// redreçada i la forma: on és cada casella. Així es pot marcar la fila.
// ═══════════════════════════════════════════════════════════════════════

const iguals = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

export class Fulls {
  /** docs[i] és el document i de la feina ja obert, o undefined si encara no. */
  docs = [];
  /** número de full → { img: Blob, forma } */
  lectures = new Map();
  /** Canvia cada cop que hi ha fulls nous o que se'n sap més: el visor ha de tornar a dibuixar. */
  versio = 0;

  buida() {
    this.docs = [];
    this.lectures.clear();
    this.versio++;
  }

  posa(lloc, doc) {
    this.docs[lloc] = doc;
    this.versio++;
  }

  /** Quin document de la feina és aquest: el que ja és obert o un de tancat amb els mateixos fitxers. −1 si és nou. */
  quin(documents, doc) {
    const obert = this.docs.indexOf(doc);
    if (obert >= 0) return obert;
    const mateix = (d) => d.pagines === doc.numPages && iguals(d.fitxers, doc.fitxers);
    return documents.findIndex((d, i) => !this.docs[i] && mateix(d));
  }

  /** On és un full: { doc, p, nom } o null si el seu document no és obert. */
  troba(documents, n) {
    let inici = 0;
    for (const [i, d] of documents.entries()) {
      if (n > inici && n <= inici + d.pagines) {
        const doc = this.docs[i];
        const p = n - inici;
        return doc ? { doc, p, nom: doc.nomPagina(p) } : null;
      }
      inici += d.pagines;
    }
    return null;
  }

  /** Els documents que la feina té apuntats i no són oberts. */
  tancats(documents) {
    return documents.filter((_, i) => !this.docs[i]);
  }

  /** Apunta el que n'ha dit el lector: Map(pàgina del document → { img, forma }). */
  posaLectures(inici, lectures) {
    for (const [p, l] of lectures) this.lectures.set(inici + p, l);
    this.versio++;
  }
}
