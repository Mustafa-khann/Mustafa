import React, { useEffect, useRef, useState } from 'react';
import { Link, useHistory, useLocation } from 'react-router-dom';
import { books } from '../data/books';
import { slugify } from '../utils/slugs';
import { usePageMetadata } from '../utils/metadata';
import './books.css';

const categories = [...new Set(books.map((book) => book.category))];
const number = (value) => String(value).padStart(2, '0');
const step = 104;
const coverWidth = 0.645;

// Compute the visible widths of the front and spine as each book turns.
// Interpolate between adjacent book centers to keep the shelf under the scroll position.
function getShelfLayout(collection, position, loop) {
  const count = collection.length;
  const slots = Array.from({ length: count }, (_, index) => {
    let distance = index - position;
    if (loop) distance -= Math.round(distance / count) * count;
    const turn = Math.min(1, Math.abs(distance));
    const angle = 6 + 82 * (turn * turn * (3 - 2 * turn));
    const radians = angle * Math.PI / 180;
    const depth = collection[index].thickness / 375;
    const spine = depth * Math.sin(radians);
    return { index, distance, angle, depth, spine, width: spine + coverWidth * Math.cos(radians) };
  }).sort((a, b) => a.distance - b.distance);

  let left = 0;
  slots.forEach((slot) => {
    slot.left = left;
    slot.center = left + slot.width / 2;
    left += slot.width + 0.018;
  });
  const before = slots.filter((slot) => slot.distance <= 0).pop() || slots[0];
  const after = slots.find((slot) => slot.distance >= 0) || slots[slots.length - 1];
  const center = before.center + (after.center - before.center) * Math.min(1, -before.distance);
  return slots.map((slot) => ({ ...slot, x: slot.left + slot.spine - center }));
}

function scrollBehavior() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}

function BookShelf({ collection }) {
  const viewport = useRef(null);
  const count = collection.length;
  const loop = count >= 16;
  const start = loop ? count : 0;
  const [position, setPosition] = useState(start);
  const current = Math.round(position) % count;
  const selected = collection[current];
  const layout = getShelfLayout(collection, position, loop);

  useEffect(() => {
    const el = viewport.current;
    el.scrollLeft = start * step;
    function handleWheel(event) {
      if (event.ctrlKey || event.shiftKey || !event.deltaY || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? el.clientWidth : 1);
      const end = el.scrollWidth - el.clientWidth;
      if ((el.scrollLeft <= 1 && delta < 0) || (el.scrollLeft >= end - 1 && delta > 0)) return;
      event.preventDefault();
      el.scrollLeft += delta;
    }
    let snapTimer;
    function settle() {
      clearTimeout(snapTimer);
      snapTimer = setTimeout(() => {
        const left = Math.round(el.scrollLeft / step) * step;
        if (Math.abs(el.scrollLeft - left) > 1) el.scrollTo({ left, behavior: scrollBehavior() });
      }, 140);
    }
    el.addEventListener('wheel', handleWheel, { passive: false });
    el.addEventListener('scroll', settle, { passive: true });
    return () => {
      el.removeEventListener('wheel', handleWheel);
      el.removeEventListener('scroll', settle);
      clearTimeout(snapTimer);
    };
  }, [start]);

  function handleScroll(event) {
    const el = event.currentTarget;
    let next = Math.max(0, Math.min(el.scrollLeft / step, (loop ? 3 * count : count) - 1));
    if (loop && (next < count / 2 || next > 2.5 * count)) {
      next += next < count ? count : -count;
      el.scrollLeft = next * step;
    }
    setPosition(next);
  }

  function browse(target) {
    viewport.current.scrollTo({ left: target * step, behavior: scrollBehavior() });
  }

  function handleKey(event) {
    const moves = { ArrowLeft: Math.round(position) - 1, ArrowRight: Math.round(position) + 1, Home: start, End: start + count - 1 };
    if (event.key in moves) {
      event.preventDefault();
      browse(moves[event.key]);
    }
  }

  return <section className="book-gallery" aria-label="Bookshelf" onKeyDown={handleKey}>
    <div className="shelf-viewport" ref={viewport} onScroll={handleScroll} tabIndex={-1}>
      <div className="shelf-track" style={{ width: `calc(100% + ${((loop ? 3 * count : count) - 1) * step}px)` }}>
        <div className="shelf-stage">
          {layout.map(({ index, distance, angle, depth, x, spine, width }) => {
            const book = collection[index];
            const serial = number(books.indexOf(book) + 1);
            const active = index === current;
            const style = {
              '--x': `${x - spine}em`, '--width': `${width}em`, '--hinge': `${spine}em`,
              '--angle': `${angle}deg`, '--tilt': `${-3 * Math.max(0, 1 - Math.abs(distance))}deg`,
              '--depth': `${depth}em`, '--cover-width': `${coverWidth}em`,
              '--cloth': book.spineColor, '--type': book.textColor, '--accent': book.accentColor,
            };
            const jacket = <span className="shelf-binding" aria-hidden="true">
              <span className="shelf-spine"><b>{serial}</b><span className="spine-lettering"><strong>{book.title}</strong><small>{book.author}</small></span></span>
              <span className={`shelf-cover jacket-${index % 4} ${book.slug === '1984' ? 'jacket-orwell' : ''}`}>
                <span className="jacket-title">{book.title}</span>
                <span className="jacket-art" />
                <span className="jacket-author">{book.author}</span>
              </span>
            </span>;
            return active
              ? <Link key={book.slug} className="shelf-book" tabIndex={-1} style={style} to={`/books/${book.slug}`} aria-label={`Read about ${book.title} by ${book.author}`}>{jacket}</Link>
              : <button key={book.slug} type="button" className="shelf-book" tabIndex={-1} style={style} onClick={() => browse(Math.round(position + distance))} aria-label={`Show ${book.title} by ${book.author}`}>{jacket}</button>;
          })}
        </div>
      </div>
    </div>
    <div className="shelf-controls">
      <button type="button" aria-label="Previous book" disabled={!loop && current === 0} onClick={() => browse(Math.round(position) - 1)}>←</button>
      <span className="shelf-status" aria-live="polite" aria-atomic="true">
        <span>{number(current + 1)} / {number(count)}</span>
        <Link to={`/books/${selected.slug}`}>{selected.title} ↗</Link>
      </span>
      <button type="button" aria-label="Next book" disabled={!loop && current === count - 1} onClick={() => browse(Math.round(position) + 1)}>→</button>
    </div>
  </section>;
}

export default function BooksPage() {
  const history = useHistory();
  const { hash } = useLocation();
  const category = categories.find((entry) => slugify(entry) === hash.slice(1));
  const collection = category ? books.filter((book) => book.category === category) : books;
  usePageMetadata({ title: 'Books — Mustafa Khan', description: 'A reading list spanning engineering, computing, science, design, and fiction.' });
  return <main className="books-page">
    <header className="shelf-heading site-main">
      <div><h1>Books</h1><span>{collection.length} {collection.length === 1 ? 'book' : 'books'}</span></div>
      <select aria-label="Book category" value={category || ''} onChange={(event) => history.push({ hash: slugify(event.target.value) })}>
        <option value="">All categories</option>
        {categories.map((entry) => <option key={entry}>{entry}</option>)}
      </select>
    </header>
    <BookShelf key={category || 'all'} collection={collection} />
  </main>;
}
