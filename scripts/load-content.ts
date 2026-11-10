// Carga el curso A1 inicial en el proyecto real. No pisa un curso que ya exista.
// Uso: npm run contenido:a1 -- --produccion
import { loadA1, loadChallenges, loadMissions, loadPlans } from "./content/load";
import { connect } from "./lib";

const { db } = connect();

loadA1(db)
  .then(async (created) => {
    console.log(created ? "Curso A1 cargado." : "El curso A1 ya existía: no se modificó.");
    console.log(`Misiones nuevas cargadas: ${await loadMissions(db)}`);
    console.log(`Planes nuevos cargados: ${await loadPlans(db)}`);
    console.log((await loadChallenges(db)) ? "Primer desafío de la comunidad cargado." : "El primer desafío ya existía.");
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
