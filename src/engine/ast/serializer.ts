import type { ExprNode, Slot } from './types';

/** Serialize an AST Slot into Casio LineIO text (also used for aria-live & copy). */
export function serializeToLineIO(slot: Slot): string {
  return slot.nodes.map(serializeNode).join('');
}

function serializeNode(node: ExprNode): string {
  switch (node.type) {
    case 'token':
      return node.display ?? node.value;
    case 'fraction':
      return `(${serializeToLineIO(node.num)})/(${serializeToLineIO(node.den)})`;
    case 'mixedFraction':
      return `${serializeToLineIO(node.whole)}⌟${serializeToLineIO(node.num)}⌟${serializeToLineIO(node.den)}`;
    case 'sqrt':
      return `√(${serializeToLineIO(node.radicand)})`;
    case 'nthRoot':
      return `${serializeToLineIO(node.index)}√(${serializeToLineIO(node.radicand)})`;
    case 'power':
      return `^(${serializeToLineIO(node.exp)})`;
    case 'logBase':
      return `log_${serializeToLineIO(node.base)}(${serializeToLineIO(node.arg)})`;
    case 'abs':
      return `Abs(${serializeToLineIO(node.inner)})`;
    case 'integral':
      return `∫(${serializeToLineIO(node.expr)},${serializeToLineIO(node.lower)},${serializeToLineIO(node.upper)})`;
    case 'derivative':
      return `d/dx(${serializeToLineIO(node.expr)},${serializeToLineIO(node.at)})`;
    case 'summation':
      return `Σ(${serializeToLineIO(node.expr)},${serializeToLineIO(node.start)},${serializeToLineIO(node.end)})`;
  }
}

/** Spoken plain-text description for screen readers (`aria-live`). */
export function serializeToSpoken(slot: Slot): string {
  if (slot.nodes.length === 0) return 'empty';
  return slot.nodes.map(speakNode).join(' ');
}

function speakNode(node: ExprNode): string {
  switch (node.type) {
    case 'token':
      if (node.value === 'π') return 'pi';
      if (node.value === '×') return 'times';
      if (node.value === '÷') return 'divided by';
      if (node.value === '−') return 'minus';
      return node.display ?? node.value;
    case 'fraction':
      return `fraction ${serializeToSpoken(node.num)} over ${serializeToSpoken(node.den)}`;
    case 'mixedFraction':
      return `${serializeToSpoken(node.whole)} and ${serializeToSpoken(node.num)} over ${serializeToSpoken(node.den)}`;
    case 'sqrt':
      return `square root of ${serializeToSpoken(node.radicand)}`;
    case 'nthRoot':
      return `${serializeToSpoken(node.index)} root of ${serializeToSpoken(node.radicand)}`;
    case 'power':
      return `to the power of ${serializeToSpoken(node.exp)}`;
    case 'logBase':
      return `log base ${serializeToSpoken(node.base)} of ${serializeToSpoken(node.arg)}`;
    case 'abs':
      return `absolute value of ${serializeToSpoken(node.inner)}`;
    case 'integral':
      return `integral from ${serializeToSpoken(node.lower)} to ${serializeToSpoken(node.upper)} of ${serializeToSpoken(node.expr)} d X`;
    case 'derivative':
      return `derivative of ${serializeToSpoken(node.expr)} at X equals ${serializeToSpoken(node.at)}`;
    case 'summation':
      return `sum from X equals ${serializeToSpoken(node.start)} to ${serializeToSpoken(node.end)} of ${serializeToSpoken(node.expr)}`;
  }
}
