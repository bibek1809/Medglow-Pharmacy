// Runs before every build: writes the photos in public/products (file name -> version) to data/bundled-photos.json.
// The website shows these when the photo storage does not answer.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'

const folder = 'public/products'
try {
  const retired = JSON.parse(readFileSync('data/retired-photos.json', 'utf8'))
  const list = {}
  for (const name of readdirSync(folder).sort()) {
    if (!/^[^/\\%?#]+\.(?:jpe?g|png|webp)$/i.test(name)) continue
    const photo = readFileSync(`${folder}/${name}`)
    if (retired[name] !== photo.length) list[name] = createHash('md5').update(photo).digest('hex').slice(0, 12)
  }
  if (Object.keys(list).length) writeFileSync('data/bundled-photos.json', `${JSON.stringify(list, null, 2)}\n`)
  console.log(`${Object.keys(list).length} spare photos`)
} catch (error) {
  console.warn('The list of spare photos stays as it is:', error.message)
}
