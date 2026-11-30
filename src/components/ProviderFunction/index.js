import React, {useEffect, useState} from 'react';
import useBrokenLinks from '@docusaurus/useBrokenLinks';
import styles from './styles.module.css';

// One function on a generated provider page, collapsed to its name and summary. Opening one closes the others on
// the page, and a link to its id (#apply) opens it.
const OPEN = 'provider-function-open';

export default function ProviderFunction({id, name, summary, children}) {
  useBrokenLinks().collectAnchor(id);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onOpen = (e) => setOpen(e.detail === id);
    const onHash = () => {
      if (window.location.hash === `#${id}`) {
        window.dispatchEvent(new CustomEvent(OPEN, {detail: id}));
        document.getElementById(id)?.scrollIntoView();
      }
    };
    window.addEventListener(OPEN, onOpen);
    window.addEventListener('hashchange', onHash);
    onHash();
    return () => {
      window.removeEventListener(OPEN, onOpen);
      window.removeEventListener('hashchange', onHash);
    };
  }, [id]);

  const toggle = () => {
    const next = open ? '' : id;
    window.dispatchEvent(new CustomEvent(OPEN, {detail: next}));
    window.history.replaceState(null, '', next ? `#${next}` : window.location.pathname + window.location.search);
  };

  return (
    <section id={id} className={`${styles.fn} ${open ? styles.open : ''}`}>
      <button type="button" className={styles.head} aria-expanded={open} aria-controls={`${id}-body`} onClick={toggle}>
        <span className={styles.chevron} aria-hidden="true" />
        <code className={styles.name}>{name}</code>
        {summary && <span className={styles.summary}>{summary}</span>}
      </button>
      <div id={`${id}-body`} className={styles.body} hidden={!open}>
        {children}
      </div>
    </section>
  );
}
