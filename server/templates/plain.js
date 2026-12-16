const { renderBody } = require('./helpers');

module.exports = function plainTemplate(resume) {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
  body { font-family: "Times New Roman", Georgia, serif; font-size: 10.5pt; color: #000; line-height: 1.35; margin: 0; }
  h1 { font-size: 18pt; margin: 0 0 3px; font-weight: bold; }
  .contact { font-size: 10pt; margin-bottom: 10px; }
  h2 { font-size: 11.5pt; margin: 12px 0 4px; font-weight: bold; }
  p { margin: 0 0 4px; }
  ul { margin: 2px 0 6px 18px; padding: 0; }
  .item { margin-bottom: 6px; }
  .row { display: flex; justify-content: space-between; font-weight: bold; gap: 12px; }
</style>
</head>
<body>${renderBody(resume)}</body>
</html>`;
};
