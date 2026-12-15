import { Fragment, type CSSProperties } from 'react'

/**
 * The words of a heading rise into place one after another, when the page opens or ("scroll") when they come into view.
 * Screen readers and Google still read one normal sentence.
 */
export default function Rise({ text, scroll = false }: { text: string; scroll?: boolean }) {
  return text.split(' ').map((word, index) => (
    <Fragment key={index}>{index > 0 && ' '}<span className={`rise ${scroll ? 'rise-scroll' : ''}`}><span style={{ '--i': index } as CSSProperties}>{word}</span></span></Fragment>
  ))
}
