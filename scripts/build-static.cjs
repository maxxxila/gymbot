const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const output=path.join(root,'.dist');
fs.mkdirSync(path.join(output,'vendor'),{recursive:true});
const files=['index.html','app.js','features.js','social.js','plan.js','auto.js','onboarding.js','import-parse.js','import.js','vendor/pdf.min.mjs','vendor/pdf.worker.min.mjs','vendor/pdfjs-LICENSE','program.js','style.css','version.json','icon.svg','angel-hero.webp'];
for(const file of files)fs.copyFileSync(path.join(root,file),path.join(output,file));
console.log('Built MAXREP static app ('+files.length+' files).');
