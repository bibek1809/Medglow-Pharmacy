import { connect as openPlain, type Socket } from 'node:net'
import { connect as openSafe } from 'node:tls'
import { mailLogin, MAIL_MARK } from '@/lib/mail'

// Keeps the shop's Gmail small: emails that the website itself sent more than 30 days ago go to Trash, and Gmail
// empties Trash after another 30 days. An email that a person wrote has no mark from lib/mail.ts and is never touched.
// Star an email in Gmail to keep it.

const MOST = 1000 // in one run, the newest ones first
const quote = (words: string) => `"${words.replace(/[\\"]/g, '\\$&')}"`

/** A very small mail reader: one command after the other, each answered with all its lines. */
async function talk<T>(open: () => Socket, work: (say: (command: string) => Promise<string>) => Promise<T>): Promise<T> {
  const socket = open()
  let heard = '', wake = () => {}, broken = ''
  const stop = (why: string) => { broken ||= why; wake() }
  socket.setEncoding('utf8').setTimeout(20_000, () => stop('no answer'))
  socket.on('data', (part: string) => { heard += part; wake() }).on('error', () => stop('no connection')).on('close', () => stop('closed'))
  const until = async (end: RegExp) => {
    for (;;) {
      const found = end.exec(heard)
      if (found) { const answer = heard.slice(0, found.index + found[0].length); heard = heard.slice(answer.length); return { answer, result: found[1] } }
      if (broken) throw new Error(broken)
      await new Promise<void>((done) => { wake = done })
    }
  }
  let count = 0
  try {
    await until(/^\* OK[^\r\n]*\r\n/)
    return await work(async (command) => {
      const tag = `M${(count += 1)}`
      socket.write(`${tag} ${command}\r\n`)
      const { answer, result } = await until(new RegExp(`(?:^|\\r\\n)${tag} (OK|NO|BAD)[^\\r\\n]*\\r\\n`))
      // Never the command itself in the message: the first one holds the password.
      if (result !== 'OK') throw new Error(`command ${count} was refused`)
      return answer
    })
  } finally { socket.destroy() }
}

/** Returns how many emails went to Trash, or null when no email is set up. */
export async function cleanSentMail(): Promise<number | null> {
  // Only for tests on your own computer: the port of a made-up mailbox.
  const test = process.env.NODE_ENV === 'development' ? Number(process.env.MAIL_TEST_IMAP) : 0
  const { user, password } = test ? { user: 'test', password: 'test' } : mailLogin()
  if (!password || (process.env.NODE_ENV === 'development' && !test)) return null
  const open = () => (test ? openPlain(test, '127.0.0.1') : openSafe({ host: 'imap.gmail.com', port: 993, servername: 'imap.gmail.com' }))
  return talk(open, async (say) => {
    await say(`LOGIN ${quote(user)} ${quote(password)}`)
    // The names of the folders depend on the language of the Gmail account, their marks do not.
    const folders = await say('LIST "" "*"')
    const folder = (mark: string) => folders.split('\r\n').find((line) => line.startsWith('* LIST') && line.includes(`\\${mark}`))?.match(/("(?:[^"\\]|\\.)*"|\S+)$/)?.[1]
    const sent = folder('Sent'), trash = folder('Trash')
    if (!sent || !trash) throw new Error('the folders were not found')
    await say(`SELECT ${sent}`)
    const old = (await say('UID SEARCH X-GM-RAW "older_than:30d -is:starred"')).match(/\* SEARCH([\d ]*)/)?.[1].trim().split(/\s+/).filter(Boolean).slice(-MOST) || []
    if (!old.length) return 0
    const heads = await say(`UID FETCH ${old.join(',')} (UID BODY.PEEK[HEADER.FIELDS (${MAIL_MARK})])`)
    const ours = heads.split(/(?:^|\r\n)(?=\* \d+ FETCH)/).flatMap((mail) => {
      const uid = mail.match(/\bUID (\d+)/)?.[1]
      return uid && old.includes(uid) && new RegExp(`^${MAIL_MARK}: website\\s*$`, 'im').test(mail) ? [uid] : []
    })
    if (ours.length) await say(`UID MOVE ${ours.join(',')} ${trash}`)
    return ours.length
  })
}
