const { renderBody } = require('./helpers');

module.exports = function compactTemplate(resume) {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
  body { font-family: Calibri, Arial, sans-serif; font-size: 9.8pt; color: #000; line-height: 1.25; margin: 0; }
  h1 { font-size: 17pt; margin: 0 0 2px; }
  .contact { font-size: 9.5pt; margin-bottom: 6px; }
  h2 { font-size: 10.5pt; border-bottom: 1px solid #444; margin: 9px 0 4px; padding-bottom: 1px; text-transform: uppercase; letter-spacing: 0.4px; }
  p { margin: 0 0 3px; }
  ul { margin: 1px 0 4px 16px; padding: 0; }
  .item { margin-bottom: 4px; }
  .row { display: flex; justify-content: space-between; font-weight: bold; gap: 10px; }
</style>
</head>
<body>${renderBody(resume)}</body>
</html>`;
};
