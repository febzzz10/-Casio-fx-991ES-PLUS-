import { Fragment, useEffect, useRef, useState } from 'react';
import type { CursorPathSegment, CursorPos, ExprNode, Slot, SlotKey } from '../engine/ast/types';

interface MathRendererProps {
  root: Slot;
  cursor?: CursorPos | null;
  overwrite?: boolean;
  lineIO?: boolean;
  readOnly?: boolean;
}

function samePath(a: CursorPathSegment[], b: CursorPathSegment[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].nodeIndex !== b[i].nodeIndex || a[i].slotKey !== b[i].slotKey) return false;
  }
  return true;
}

function getSlotScale(depth: number): string | undefined {
  if (depth <= 0) return undefined;
  const px = Math.max(12, 18 - depth * 2.5);
  return `${px}px`;
}

export function MathRenderer({
  root,
  cursor = null,
  overwrite = false,
  lineIO = false,
  readOnly = false,
}: MathRendererProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [scrollOffset, setScrollOffset] = useState(0);
  const [overflowLeft, setOverflowLeft] = useState(false);
  const [overflowRight, setOverflowRight] = useState(false);

  useEffect(() => {
    const outer = containerRef.current;
    const inner = contentRef.current;
    if (!outer || !inner) return;
    const outerW = outer.clientWidth;
    const innerW = inner.scrollWidth;
    if (innerW <= outerW) {
      setScrollOffset(0);
      setOverflowLeft(false);
      setOverflowRight(false);
      return;
    }
    const cursorEl = inner.querySelector('.math-cursor') as HTMLElement | null;
    let nextOffset = scrollOffset;
    if (cursorEl) {
      const innerRect = inner.getBoundingClientRect();
      const cLeft = cursorEl.getBoundingClientRect().left - innerRect.left;
      if (cLeft - nextOffset > outerW - 14) {
        nextOffset = cLeft - outerW + 18;
      } else if (cLeft - nextOffset < 8) {
        nextOffset = Math.max(0, cLeft - 14);
      }
    } else {
      nextOffset = 0;
    }
    const maxOff = Math.max(0, innerW - outerW + 6);
    nextOffset = Math.max(0, Math.min(maxOff, nextOffset));
    setScrollOffset(nextOffset);
    setOverflowLeft(nextOffset > 1);
    setOverflowRight(nextOffset < maxOff - 1);
  }, [root, cursor, lineIO, scrollOffset]);

  if (lineIO) {
    const renderLineCursor = () => (
      <span className={`math-cursor ${overwrite ? 'math-cursor--overwrite' : ''}`} />
    );

    const renderLineSlot = (slot: Slot, path: CursorPathSegment[]): JSX.Element => {
      const isActive = !readOnly && cursor !== null && samePath(cursor.path, path);
      return (
        <>
          {isActive && cursor.index === 0 && renderLineCursor()}
          {slot.nodes.map((node, i) => (
            <Fragment key={node.id}>
              {renderLineNode(node, path, i)}
              {isActive && cursor.index === i + 1 && renderLineCursor()}
            </Fragment>
          ))}
        </>
      );
    };

    const renderLineNode = (node: ExprNode, path: CursorPathSegment[], idx: number): JSX.Element => {
      const cp = (key: SlotKey): CursorPathSegment[] => [...path, { nodeIndex: idx, slotKey: key }];
      switch (node.type) {
        case 'token':
          return <span>{node.display ?? node.value}</span>;
        case 'fraction':
          return (
            <span>
              ({renderLineSlot(node.num, cp('num'))})/({renderLineSlot(node.den, cp('den'))})
            </span>
          );
        case 'mixedFraction':
          return (
            <span>
              {renderLineSlot(node.whole, cp('whole'))}⌟{renderLineSlot(node.num, cp('num'))}⌟{renderLineSlot(node.den, cp('den'))}
            </span>
          );
        case 'sqrt':
          return <span>√({renderLineSlot(node.radicand, cp('radicand'))})</span>;
        case 'nthRoot':
          return (
            <span>
              {renderLineSlot(node.index, cp('index'))}√({renderLineSlot(node.radicand, cp('radicand'))})
            </span>
          );
        case 'power':
          return <span>^({renderLineSlot(node.exp, cp('exp'))})</span>;
        case 'logBase':
          return (
            <span>
              log_{renderLineSlot(node.base, cp('base'))}({renderLineSlot(node.arg, cp('arg'))})
            </span>
          );
        case 'abs':
          return <span>Abs({renderLineSlot(node.inner, cp('inner'))})</span>;
        case 'integral':
          return (
            <span>
              ∫({renderLineSlot(node.expr, cp('expr'))},{renderLineSlot(node.lower, cp('lower'))},{renderLineSlot(node.upper, cp('upper'))})
            </span>
          );
        case 'derivative':
          return (
            <span>
              d/dx({renderLineSlot(node.expr, cp('expr'))},{renderLineSlot(node.at, cp('at'))})
            </span>
          );
        case 'summation':
          return (
            <span>
              Σ({renderLineSlot(node.expr, cp('expr'))},{renderLineSlot(node.start, cp('start'))},{renderLineSlot(node.end, cp('end'))})
            </span>
          );
      }
    };

    return (
      <div className="lcd-expr-area" ref={containerRef}>
        <div
          className="lcd-expr-scroll"
          ref={contentRef}
          style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: '15px',
            transform: `translateX(-${scrollOffset}px)`,
          }}
        >
          {renderLineSlot(root, [])}
        </div>
        {overflowLeft && <span className="lcd-overflow-arrow lcd-overflow-arrow--left">◂</span>}
        {overflowRight && <span className="lcd-overflow-arrow lcd-overflow-arrow--right">▸</span>}
      </div>
    );
  }

  const renderSlot = (slot: Slot, path: CursorPathSegment[], depth: number) => {
    const isActiveSlot = !readOnly && cursor !== null && samePath(cursor.path, path);
    const showEmptyBox = slot.nodes.length === 0 && depth > 0;
    const scaleFont = depth > 0 ? getSlotScale(depth) : undefined;

    return (
      <span className="math-slot" style={scaleFont ? { fontSize: scaleFont } : undefined}>
        {isActiveSlot && cursor.index === 0 && (
          <span className={`math-cursor ${overwrite ? 'math-cursor--overwrite' : ''}`} />
        )}
        {showEmptyBox && !isActiveSlot && <span className="math-empty-slot" aria-hidden="true" />}
        {showEmptyBox && isActiveSlot && <span className="math-empty-slot" aria-hidden="true" />}
        {slot.nodes.map((node, i) => (
          <Fragment key={node.id}>
            {renderNode(node, path, i, depth)}
            {isActiveSlot && cursor.index === i + 1 && (
              <span className={`math-cursor ${overwrite ? 'math-cursor--overwrite' : ''}`} />
            )}
          </Fragment>
        ))}
      </span>
    );
  };

  const childPath = (path: CursorPathSegment[], nodeIndex: number, slotKey: SlotKey): CursorPathSegment[] => [
    ...path,
    { nodeIndex, slotKey },
  ];

  const renderNode = (node: ExprNode, path: CursorPathSegment[], idx: number, depth: number) => {
    switch (node.type) {
      case 'token': {
        if (node.kind === 'exp10') {
          return (
            <span style={{ fontSize: '0.86em', margin: '0 0.5px' }}>
              ×10
            </span>
          );
        }
        return <span>{node.display ?? node.value}</span>;
      }
      case 'fraction':
        return (
          <span className="math-frac">
            <span className="math-frac-num">{renderSlot(node.num, childPath(path, idx, 'num'), depth + 1)}</span>
            <span className="math-frac-den">{renderSlot(node.den, childPath(path, idx, 'den'), depth + 1)}</span>
          </span>
        );
      case 'mixedFraction':
        return (
          <span className="math-mixed">
            <span>{renderSlot(node.whole, childPath(path, idx, 'whole'), depth + 1)}</span>
            <span className="math-frac">
              <span className="math-frac-num">{renderSlot(node.num, childPath(path, idx, 'num'), depth + 1)}</span>
              <span className="math-frac-den">{renderSlot(node.den, childPath(path, idx, 'den'), depth + 1)}</span>
            </span>
          </span>
        );
      case 'sqrt':
        return (
          <span className="math-root">
            <span className="math-root-sign" aria-hidden="true">
              <svg viewBox="0 0 11 26" width="10" height="100%" preserveAspectRatio="none">
                <path
                  d="M0.5 15 L3.2 15 L5.6 24.5 L10.6 0.8"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            </span>
            <span className="math-root-body">
              {renderSlot(node.radicand, childPath(path, idx, 'radicand'), depth + 1)}
            </span>
          </span>
        );
      case 'nthRoot':
        return (
          <span className="math-root">
            <span className="math-root-index">
              {renderSlot(node.index, childPath(path, idx, 'index'), depth + 2)}
            </span>
            <span className="math-root-sign" aria-hidden="true">
              <svg viewBox="0 0 11 26" width="10" height="100%" preserveAspectRatio="none">
                <path
                  d="M0.5 15 L3.2 15 L5.6 24.5 L10.6 0.8"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            </span>
            <span className="math-root-body">
              {renderSlot(node.radicand, childPath(path, idx, 'radicand'), depth + 1)}
            </span>
          </span>
        );
      case 'power':
        return <span className="math-sup">{renderSlot(node.exp, childPath(path, idx, 'exp'), depth + 1)}</span>;
      case 'logBase':
        return (
          <span style={{ display: 'inline-flex', alignItems: 'center' }}>
            <span>log</span>
            <span className="math-sub">{renderSlot(node.base, childPath(path, idx, 'base'), depth + 1)}</span>
            <span>(</span>
            {renderSlot(node.arg, childPath(path, idx, 'arg'), depth + 1)}
            <span>)</span>
          </span>
        );
      case 'abs':
        return (
          <span className="math-abs">
            <span className="math-abs-bar" />
            {renderSlot(node.inner, childPath(path, idx, 'inner'), depth + 1)}
            <span className="math-abs-bar" />
          </span>
        );
      case 'integral':
        return (
          <span className="math-integral">
            <span className="math-integral-symbol" aria-hidden="true">
              <svg viewBox="0 0 14 48" width="12" height="46">
                <path
                  d="M12.5 3.5 C9.2 2.5 7.5 4.8 7.5 9.2 L7.5 38.8 C7.5 43.2 5.8 45.5 2.5 44.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <span className="math-integral-limits">
              <span>{renderSlot(node.upper, childPath(path, idx, 'upper'), depth + 1)}</span>
              <span>{renderSlot(node.lower, childPath(path, idx, 'lower'), depth + 1)}</span>
            </span>
            <span className="math-integral-expr">
              {renderSlot(node.expr, childPath(path, idx, 'expr'), depth + 1)}
              <span style={{ marginLeft: '1px' }}>dX</span>
            </span>
          </span>
        );
      case 'derivative':
        return (
          <span className="math-deriv">
            <span className="math-frac" style={{ fontSize: '0.68em' }}>
              <span className="math-frac-num">d</span>
              <span className="math-frac-den">dX</span>
            </span>
            <span>(</span>
            {renderSlot(node.expr, childPath(path, idx, 'expr'), depth + 1)}
            <span>)</span>
            <span className="math-deriv-at">
              <span>X=</span>
              {renderSlot(node.at, childPath(path, idx, 'at'), depth + 1)}
            </span>
          </span>
        );
      case 'summation':
        return (
          <span className="math-sum">
            <span className="math-sum-stack">
              <span className="math-sum-limit">
                {renderSlot(node.end, childPath(path, idx, 'end'), depth + 2)}
              </span>
              <span className="math-sum-glyph">Σ</span>
              <span className="math-sum-limit" style={{ display: 'inline-flex', alignItems: 'center' }}>
                <span>X=</span>
                {renderSlot(node.start, childPath(path, idx, 'start'), depth + 2)}
              </span>
            </span>
            <span>(</span>
            {renderSlot(node.expr, childPath(path, idx, 'expr'), depth + 1)}
            <span>)</span>
          </span>
        );
    }
  };

  return (
    <div className="lcd-expr-area" ref={containerRef}>
      <div
        className="lcd-expr-scroll"
        ref={contentRef}
        style={{ transform: `translateX(-${scrollOffset}px)` }}
      >
        {renderSlot(root, [], 0)}
      </div>
      {overflowLeft && <span className="lcd-overflow-arrow lcd-overflow-arrow--left">◂</span>}
      {overflowRight && <span className="lcd-overflow-arrow lcd-overflow-arrow--right">▸</span>}
    </div>
  );
}
