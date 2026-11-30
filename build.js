const { run } = require('./lib');
run().then(({ _shared, ...r }) => {
  require('fs').writeFileSync('docs/clients.json', JSON.stringify(r, null, 2));
  console.log(r.stats);
});
