const { run } = require('../lib');
module.exports = async (req, res) => {
  try {
    const { _shared, ...result } = await run();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.status(200).send(JSON.stringify(result));
  } catch (e) {
    res.status(502).json({ error: String(e.message || e) });
  }
};
