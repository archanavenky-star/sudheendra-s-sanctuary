export type ToggleableBlockTag = "h2" | "h3" | "blockquote";

const BLOCK_CONTAINER_TAGS = new Set([
  "P",
  "H1",
  "H2",
  "H3",
  "BLOCKQUOTE",
  "LI",
  "PRE",
  "DIV",
]);

const HEADING_OR_WRAPPER_BLOCK_TAGS = new Set([
  "H1",
  "H2",
  "H3",
  "BLOCKQUOTE",
  "UL",
  "OL",
  "LI",
  "PRE",
  "DIV",
]);

const INLINE_FORMATTING_TAGS = new Set([
  "STRONG",
  "B",
  "EM",
  "I",
  "U",
  "S",
  "DEL",
  "STRIKE",
  "A",
  "CODE",
  "SPAN",
]);

/**
 * Strips block and inline markdown syntax from plain text without adding HTML tags.
 */
export function stripMarkdownFormatting(text: string): string {
  let result = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) =>
      line
        .replace(/^[ \t]*#{1,6}[ \t]+/, "")
        .replace(/^[ \t]*>[ \t]?/, "")
        .replace(/^[ \t]*[-*+][ \t]+/, "")
        .replace(/^[ \t]*\d+\.[ \t]+/, ""),
    )
    .join("\n");

  for (let pass = 0; pass < 5; pass += 1) {
    const next = result
      .replace(/!\[([^\]]*)\]\([^\s)]+(?:\s+"[^"]*")?\)/g, "$1")
      .replace(/\[([^\]]+)\]\([^\s)]+(?:\s+"[^"]*")?\)/g, "$1")
      .replace(/\*\*\*(\S(?:[\s\S]*?\S)?)\*\*\*/g, "$1")
      .replace(/\*\*(\S(?:[\s\S]*?\S)?)\*\*/g, "$1")
      .replace(/__(\S(?:[\s\S]*?\S)?)__/g, "$1")
      .replace(/\*(\S(?:[^\n*]*?\S)?)\*/g, "$1")
      .replace(
        /(^|[^A-Za-z0-9_])_(\S(?:[^\n_]*?\S)?)_(?=[^A-Za-z0-9_]|$)/g,
        "$1$2",
      )
      .replace(/\+\+(\S(?:[\s\S]*?\S)?)\+\+/g, "$1")
      .replace(/~~(\S(?:[\s\S]*?\S)?)~~/g, "$1")
      .replace(/`([^`]+)`/g, "$1");

    if (next === result) break;
    result = next;
  }

  return result;
}

const isElement = (node: Node | null): node is HTMLElement =>
  Boolean(node && node.nodeType === Node.ELEMENT_NODE);

const getNormalizedText = (node: Node): string =>
  (node.textContent ?? "").replace(/\u200B/g, "").trim();

const closestWithin = (
  node: Node | null,
  predicate: (el: HTMLElement) => boolean,
  root: HTMLElement,
): HTMLElement | null => {
  let current: Node | null = node;
  while (current && current !== root) {
    if (isElement(current) && predicate(current)) {
      return current;
    }
    current = current.parentNode;
  }
  return null;
};

const unwrapElement = (el: HTMLElement): ChildNode[] => {
  const parent = el.parentNode;
  if (!parent) return [];
  const moved: ChildNode[] = [];
  while (el.firstChild) {
    const child = el.firstChild;
    parent.insertBefore(child, el);
    moved.push(child);
  }
  el.remove();
  return moved;
};

const selectNodes = (selection: Selection, nodes: Node[]) => {
  const valid = nodes.filter((node) => node.isConnected);
  if (valid.length === 0) return;
  const nextRange = document.createRange();
  nextRange.setStartBefore(valid[0]);
  nextRange.setEndAfter(valid[valid.length - 1]);
  selection.removeAllRanges();
  selection.addRange(nextRange);
};

const selectElementContents = (selection: Selection, el: HTMLElement) => {
  const nextRange = document.createRange();
  nextRange.selectNodeContents(el);
  selection.removeAllRanges();
  selection.addRange(nextRange);
};

const rangeCoversElementText = (range: Range, el: HTMLElement): boolean => {
  const fullText = getNormalizedText(el);
  if (!fullText) return true;
  const selectedText = range.toString().replace(/\u200B/g, "").trim();
  return selectedText === fullText;
};

const stripFormattingFromNodeTree = (
  container: Node,
  options: { unwrapParagraphs: boolean },
) => {
  const doc = container.ownerDocument ?? document;
  const shouldUnwrap = (tagName: string) => {
    if (tagName === "P") return options.unwrapParagraphs;
    return (
      HEADING_OR_WRAPPER_BLOCK_TAGS.has(tagName) ||
      INLINE_FORMATTING_TAGS.has(tagName)
    );
  };

  // Unwrap bottom-up / iteratively so nested blocks and inline tags are stripped cleanly,
  // while keeping pre-existing <br> tags intact.
  let unwrappedAny = true;
  while (unwrappedAny) {
    unwrappedAny = false;
    const walker = doc.createTreeWalker(container, NodeFilter.SHOW_ELEMENT);
    let node = walker.nextNode();
    while (node) {
      const el = node as HTMLElement;
      if (shouldUnwrap(el.tagName)) {
        const isBlock = BLOCK_CONTAINER_TAGS.has(el.tagName);
        if (isBlock) {
          const prev = el.previousSibling;
          const next = el.nextSibling;
          const hasInner = getNormalizedText(el).length > 0;
          const isPrevInline =
            Boolean(prev) &&
            prev!.nodeName !== "BR" &&
            (!isElement(prev) || !BLOCK_CONTAINER_TAGS.has(prev.tagName));
          const isNextInline =
            Boolean(next) &&
            next!.nodeName !== "BR" &&
            (!isElement(next) || !BLOCK_CONTAINER_TAGS.has(next.tagName));
          const needsBeforeSpace =
            hasInner &&
            isPrevInline &&
            getNormalizedText(prev!).length > 0 &&
            !/\s$/.test(prev!.textContent ?? "") &&
            !/^\s/.test(el.textContent ?? "");
          const needsAfterSpace =
            hasInner &&
            isNextInline &&
            getNormalizedText(next!).length > 0 &&
            !/\s$/.test(el.textContent ?? "") &&
            !/^\s/.test(next!.textContent ?? "");

          if (needsBeforeSpace && el.parentNode) {
            el.parentNode.insertBefore(doc.createTextNode(" "), el);
          }
          if (needsAfterSpace && el.parentNode) {
            el.parentNode.insertBefore(doc.createTextNode(" "), el.nextSibling);
          }
        }
        unwrapElement(el);
        unwrappedAny = true;
        break;
      }
      node = walker.nextNode();
    }
  }

  container.normalize();

  const textWalker = doc.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let textNode = textWalker.nextNode();
  while (textNode) {
    textNodes.push(textNode as Text);
    textNode = textWalker.nextNode();
  }

  for (const node of textNodes) {
    const raw = node.textContent ?? "";
    if (raw) {
      node.textContent = stripMarkdownFormatting(raw);
    }
  }
};

const liftListItemOutOfList = (li: HTMLElement, root: HTMLElement): HTMLElement => {
  const list = closestWithin(li, (el) => el.tagName === "UL" || el.tagName === "OL", root);
  if (!list || !list.parentNode) return li;

  const listItems = Array.from(list.children).filter(
    (child): child is HTMLElement => child.tagName === "LI",
  );
  const idx = listItems.indexOf(li);
  if (idx === -1) return li;

  const beforeItems = listItems.slice(0, idx);
  const afterItems = listItems.slice(idx + 1);
  const parent = list.parentNode;

  if (beforeItems.length > 0) {
    const beforeList = document.createElement(list.tagName.toLowerCase());
    beforeItems.forEach((item) => beforeList.appendChild(item));
    parent.insertBefore(beforeList, list);
  }

  parent.insertBefore(li, list);

  if (afterItems.length > 0) {
    const afterList = document.createElement(list.tagName.toLowerCase());
    afterItems.forEach((item) => afterList.appendChild(item));
    parent.insertBefore(afterList, list);
  }

  list.remove();
  return li;
};

const getInlineSpanForRange = (
  range: Range,
  root: HTMLElement,
): HTMLElement | null => {
  let highestCovering: HTMLElement | null = null;
  let current: Node | null = range.commonAncestorContainer;

  while (current && current !== root) {
    if (isElement(current) && INLINE_FORMATTING_TAGS.has(current.tagName)) {
      if (rangeCoversElementText(range, current)) {
        highestCovering = current;
      } else {
        break;
      }
    } else if (isElement(current) && BLOCK_CONTAINER_TAGS.has(current.tagName)) {
      break;
    }
    current = current.parentNode;
  }

  return highestCovering;
};

const splitOutOfInlineAncestors = (range: Range, root: HTMLElement) => {
  let inlineAncestor = closestWithin(
    range.commonAncestorContainer,
    (el) => INLINE_FORMATTING_TAGS.has(el.tagName),
    root,
  );

  while (inlineAncestor && inlineAncestor.parentNode) {
    const afterRange = document.createRange();
    afterRange.setStart(range.endContainer, range.endOffset);
    afterRange.setEndAfter(inlineAncestor.lastChild ?? inlineAncestor);
    const afterFragment = afterRange.extractContents();

    const selectedFragment = range.extractContents();

    const insertRef = inlineAncestor;
    const parent = inlineAncestor.parentNode;

    const afterHasContent = getNormalizedText(afterFragment).length > 0 || afterFragment.querySelector("img");
    if (afterHasContent) {
      const trailingClone = inlineAncestor.cloneNode(false) as HTMLElement;
      trailingClone.appendChild(afterFragment);
      parent.insertBefore(trailingClone, insertRef.nextSibling);
    }

    const firstChild = selectedFragment.firstChild;
    const lastChild = selectedFragment.lastChild;
    parent.insertBefore(selectedFragment, insertRef.nextSibling);

    if (
      getNormalizedText(inlineAncestor).length === 0 &&
      !inlineAncestor.querySelector("img")
    ) {
      inlineAncestor.remove();
    }

    if (firstChild && lastChild) {
      range.setStartBefore(firstChild);
      range.setEndAfter(lastChild);
    }

    inlineAncestor = closestWithin(
      range.commonAncestorContainer,
      (el) => INLINE_FORMATTING_TAGS.has(el.tagName),
      root,
    );
  }
};

const rangesOverlap = (a: Range, b: Range): boolean => {
  const aStart = a.cloneRange();
  aStart.collapse(true);
  const aEnd = a.cloneRange();
  aEnd.collapse(false);
  const bStart = b.cloneRange();
  bStart.collapse(true);
  const bEnd = b.cloneRange();
  bEnd.collapse(false);

  return (
    aEnd.compareBoundaryPoints(Range.START_TO_START, bStart) > 0 &&
    aStart.compareBoundaryPoints(Range.START_TO_START, bEnd) < 0
  );
};

const clampRangeToNode = (range: Range, node: Node): Range => {
  const nodeRange = document.createRange();
  if (isElement(node)) {
    nodeRange.selectNodeContents(node);
  } else {
    nodeRange.selectNode(node);
  }

  const subRange = nodeRange.cloneRange();

  const rStart = range.cloneRange();
  rStart.collapse(true);
  const nStart = nodeRange.cloneRange();
  nStart.collapse(true);
  if (rStart.compareBoundaryPoints(Range.START_TO_START, nStart) > 0) {
    subRange.setStart(range.startContainer, range.startOffset);
  }

  const rEnd = range.cloneRange();
  rEnd.collapse(false);
  const nEnd = nodeRange.cloneRange();
  nEnd.collapse(false);
  if (rEnd.compareBoundaryPoints(Range.START_TO_START, nEnd) < 0) {
    subRange.setEnd(range.endContainer, range.endOffset);
  }

  return subRange;
};

const clearInlineSelectionWithinContainer = (
  subRange: Range,
  container: HTMLElement,
): Node[] => {
  const coveringInline = getInlineSpanForRange(subRange, container);
  if (coveringInline) {
    subRange.selectNode(coveringInline);
  } else if (
    closestWithin(
      subRange.commonAncestorContainer,
      (el) => INLINE_FORMATTING_TAGS.has(el.tagName),
      container,
    )
  ) {
    splitOutOfInlineAncestors(subRange, container);
  }

  const fragment = subRange.extractContents();
  stripFormattingFromNodeTree(fragment, { unwrapParagraphs: false });
  const insertedNodes = Array.from(fragment.childNodes);
  subRange.insertNode(fragment);
  return insertedNodes;
};

/**
 * Removes HTML formatting tags and markdown syntax for the current editor selection
 * while preserving paragraph structure (<p>), <br> tags, and line breaks.
 */
export function clearEditorFormatting(root: HTMLElement): boolean {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) {
    stripFormattingFromNodeTree(root, { unwrapParagraphs: false });
    return true;
  }

  const range = selection.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer)) {
    return false;
  }

  // Handle collapsed caret inside a block or bare text line.
  if (range.collapsed) {
    const enclosingLi = closestWithin(
      range.startContainer,
      (el) => el.tagName === "LI",
      root,
    );
    if (enclosingLi) {
      liftListItemOutOfList(enclosingLi, root);
      stripFormattingFromNodeTree(enclosingLi, { unwrapParagraphs: false });
      const moved = unwrapElement(enclosingLi);
      selectNodes(selection, moved);
      return true;
    }

    const enclosingSpecialBlock = closestWithin(
      range.startContainer,
      (el) =>
        el.tagName === "H1" ||
        el.tagName === "H2" ||
        el.tagName === "H3" ||
        el.tagName === "BLOCKQUOTE" ||
        el.tagName === "PRE",
      root,
    );
    if (enclosingSpecialBlock) {
      stripFormattingFromNodeTree(enclosingSpecialBlock, {
        unwrapParagraphs: false,
      });
      const moved = unwrapElement(enclosingSpecialBlock);
      selectNodes(selection, moved);
      return true;
    }

    const enclosingParagraph = closestWithin(
      range.startContainer,
      (el) => el.tagName === "P",
      root,
    );
    if (enclosingParagraph) {
      stripFormattingFromNodeTree(enclosingParagraph, {
        unwrapParagraphs: false,
      });
      selectElementContents(selection, enclosingParagraph);
      return true;
    }

    stripFormattingFromNodeTree(root, { unwrapParagraphs: false });
    return true;
  }

  // Non-collapsed selection covering a single special block (H1/H2/H3/BLOCKQUOTE/LI/PRE).
  const enclosingLi = closestWithin(
    range.commonAncestorContainer,
    (el) => el.tagName === "LI",
    root,
  );
  if (enclosingLi && rangeCoversElementText(range, enclosingLi)) {
    liftListItemOutOfList(enclosingLi, root);
    stripFormattingFromNodeTree(enclosingLi, { unwrapParagraphs: false });
    const moved = unwrapElement(enclosingLi);
    selectNodes(selection, moved);
    return true;
  }

  const enclosingSpecialBlock = closestWithin(
    range.commonAncestorContainer,
    (el) =>
      el.tagName === "H1" ||
      el.tagName === "H2" ||
      el.tagName === "H3" ||
      el.tagName === "BLOCKQUOTE" ||
      el.tagName === "PRE",
    root,
  );
  if (enclosingSpecialBlock && rangeCoversElementText(range, enclosingSpecialBlock)) {
    stripFormattingFromNodeTree(enclosingSpecialBlock, {
      unwrapParagraphs: false,
    });
    const moved = unwrapElement(enclosingSpecialBlock);
    selectNodes(selection, moved);
    return true;
  }

  const enclosingParagraph = closestWithin(
    range.commonAncestorContainer,
    (el) => el.tagName === "P",
    root,
  );
  if (enclosingParagraph && rangeCoversElementText(range, enclosingParagraph)) {
    stripFormattingFromNodeTree(enclosingParagraph, {
      unwrapParagraphs: false,
    });
    selectElementContents(selection, enclosingParagraph);
    return true;
  }

  // Multi-block / multi-paragraph selection at root: preserve <p> structure & <br>,
  // stripping formatting block-by-block.
  if (range.commonAncestorContainer === root) {
    const overlappingChildren = Array.from(root.childNodes).filter((child) => {
      if (child.nodeName === "BR") return false;
      const childRange = document.createRange();
      childRange.selectNode(child);
      return rangesOverlap(range, childRange);
    });

    if (overlappingChildren.length > 1) {
      const touchedNodes: Node[] = [];
      for (const child of overlappingChildren) {
        if (!isElement(child)) {
          const textRange = clampRangeToNode(range, child);
          const frag = textRange.extractContents();
          stripFormattingFromNodeTree(frag, { unwrapParagraphs: false });
          const nodes = Array.from(frag.childNodes);
          textRange.insertNode(frag);
          touchedNodes.push(...nodes);
          continue;
        }

        if (child.tagName === "UL" || child.tagName === "OL") {
          const lis = Array.from(child.children).filter(
            (el): el is HTMLElement => el.tagName === "LI",
          );
          for (const li of lis) {
            const liRange = document.createRange();
            liRange.selectNode(li);
            if (!rangesOverlap(range, liRange)) continue;
            liftListItemOutOfList(li, root);
            stripFormattingFromNodeTree(li, { unwrapParagraphs: false });
            touchedNodes.push(...unwrapElement(li));
          }
          continue;
        }

        const subRange = clampRangeToNode(range, child);
        if (child.tagName === "P") {
          if (rangeCoversElementText(subRange, child)) {
            stripFormattingFromNodeTree(child, { unwrapParagraphs: false });
            touchedNodes.push(child);
          } else {
            touchedNodes.push(...clearInlineSelectionWithinContainer(subRange, child));
          }
          continue;
        }

        if (
          child.tagName === "H1" ||
          child.tagName === "H2" ||
          child.tagName === "H3" ||
          child.tagName === "BLOCKQUOTE" ||
          child.tagName === "PRE"
        ) {
          if (rangeCoversElementText(subRange, child)) {
            stripFormattingFromNodeTree(child, { unwrapParagraphs: false });
            const prev = child.previousSibling;
            const prevIsInline =
              Boolean(prev) &&
              prev!.nodeName !== "BR" &&
              (!isElement(prev) || !BLOCK_CONTAINER_TAGS.has(prev.tagName));
            if (
              prevIsInline &&
              getNormalizedText(prev!).length > 0 &&
              !/\s$/.test(prev!.textContent ?? "") &&
              !/^\s/.test(child.textContent ?? "")
            ) {
              child.parentNode?.insertBefore(document.createTextNode(" "), child);
            }
            touchedNodes.push(...unwrapElement(child));
          } else {
            touchedNodes.push(...clearInlineSelectionWithinContainer(subRange, child));
          }
          continue;
        }

        const frag = subRange.extractContents();
        stripFormattingFromNodeTree(frag, { unwrapParagraphs: false });
        const nodes = Array.from(frag.childNodes);
        subRange.insertNode(frag);
        touchedNodes.push(...nodes);
      }

      root.normalize();
      selectNodes(selection, touchedNodes);
      return true;
    }
  }

  // Partial or inline selection inside a single block or inline wrapper.
  const insertedNodes = clearInlineSelectionWithinContainer(range, root);

  // Remove any empty wrappers left behind by extraction without removing <br> or inserting <p>.
  for (const el of Array.from(root.querySelectorAll("h1,h2,h3,blockquote,li,ul,ol,strong,b,em,i,u,s,del,strike,a,code"))) {
    if (getNormalizedText(el).length === 0 && !el.querySelector("img,br")) {
      el.remove();
    }
  }

  root.normalize();
  selectNodes(selection, insertedNodes);
  return true;
}

/**
 * Toggles a block formatting tag (<h2/>, <h3/>, <blockquote/>) cleanly on the current selection
 * by adding or removing only that tag without inserting <br>.
 */
export function toggleEditorBlockTag(
  root: HTMLElement,
  tagName: ToggleableBlockTag,
): boolean {
  const upperTag = tagName.toUpperCase();
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return false;

  const range = selection.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer)) return false;

  // 1. If already inside <tagName>, remove ONLY <tagName> (no <br>, no new <p>).
  const existingTarget = closestWithin(
    range.commonAncestorContainer,
    (el) => el.tagName === upperTag,
    root,
  );
  if (existingTarget) {
    if (upperTag === "BLOCKQUOTE") {
      const innerParagraphs = Array.from(existingTarget.children).filter(
        (child): child is HTMLElement => child.tagName === "P",
      );
      if (
        innerParagraphs.length === 1 &&
        existingTarget.children.length === 1 &&
        getNormalizedText(existingTarget) === getNormalizedText(innerParagraphs[0])
      ) {
        unwrapElement(innerParagraphs[0]);
      }
    }
    const moved = unwrapElement(existingTarget);
    root.normalize();
    selectNodes(selection, moved);
    return true;
  }

  // 2. If selection is collapsed inside another block wrapper (p, h1, h2, h3, blockquote),
  // or non-collapsed selection covers an entire block wrapper, replace that wrapper cleanly.
  const enclosingBlock = closestWithin(
    range.commonAncestorContainer,
    (el) =>
      el.tagName === "P" ||
      el.tagName === "H1" ||
      el.tagName === "H2" ||
      el.tagName === "H3" ||
      el.tagName === "BLOCKQUOTE",
    root,
  );

  if (
    enclosingBlock &&
    (range.collapsed || rangeCoversElementText(range, enclosingBlock))
  ) {
    if (enclosingBlock.tagName === "BLOCKQUOTE") {
      const innerP = enclosingBlock.querySelector(":scope > p");
      if (innerP && enclosingBlock.children.length === 1) {
        unwrapElement(innerP as HTMLElement);
      }
    }
    const replacement = document.createElement(tagName);
    while (enclosingBlock.firstChild) {
      replacement.appendChild(enclosingBlock.firstChild);
    }
    enclosingBlock.replaceWith(replacement);
    root.normalize();
    selectElementContents(selection, replacement);
    return true;
  }

  // 3. Collapsed cursor in bare text directly under root (no block wrapper).
  if (range.collapsed) {
    const startNode = range.startContainer;
    if (startNode === root && root.childNodes.length === 0) {
      const emptyBlock = document.createElement(tagName);
      root.appendChild(emptyBlock);
      const nextRange = document.createRange();
      nextRange.selectNodeContents(emptyBlock);
      nextRange.collapse(true);
      selection.removeAllRanges();
      selection.addRange(nextRange);
      return true;
    }

    const anchorChild =
      startNode.parentNode === root
        ? startNode
        : closestWithin(startNode, (el) => el.parentNode === root, root);

    if (anchorChild && anchorChild.nodeName !== "BR") {
      const isInlineTopNode = (node: Node) =>
        node.nodeName !== "BR" &&
        (!isElement(node) || !BLOCK_CONTAINER_TAGS.has(node.tagName));

      const sliceNodes: Node[] = [anchorChild];
      let cursor = anchorChild.previousSibling;
      while (cursor && isInlineTopNode(cursor)) {
        sliceNodes.unshift(cursor);
        cursor = cursor.previousSibling;
      }
      cursor = anchorChild.nextSibling;
      while (cursor && isInlineTopNode(cursor)) {
        sliceNodes.push(cursor);
        cursor = cursor.nextSibling;
      }

      const block = document.createElement(tagName);
      root.insertBefore(block, sliceNodes[0]);
      sliceNodes.forEach((node) => block.appendChild(node));
      root.normalize();
      selectElementContents(selection, block);
      return true;
    }
    return false;
  }

  // 4. Non-collapsed range: wrap selected fragment in <tagName> without adding or removing <br>.
  if (enclosingBlock && enclosingBlock.parentNode) {
    const afterRange = document.createRange();
    afterRange.setStart(range.endContainer, range.endOffset);
    afterRange.setEndAfter(enclosingBlock.lastChild ?? enclosingBlock);
    const afterFragment = afterRange.extractContents();
    const selectedFragment = range.extractContents();

    for (const nested of Array.from(
      selectedFragment.querySelectorAll("p,div,h1,h2,h3,blockquote"),
    )) {
      unwrapElement(nested as HTMLElement);
    }

    const block = document.createElement(tagName);
    block.appendChild(selectedFragment);

    const parent = enclosingBlock.parentNode;
    parent.insertBefore(block, enclosingBlock.nextSibling);

    const hasTrailingContent =
      getNormalizedText(afterFragment).length > 0 ||
      Boolean(afterFragment.querySelector("img,br"));
    if (hasTrailingContent) {
      const trailingBlock = document.createElement(
        enclosingBlock.tagName.toLowerCase(),
      );
      trailingBlock.appendChild(afterFragment);
      if (
        getNormalizedText(trailingBlock).length > 0 ||
        trailingBlock.querySelector("img,br")
      ) {
        parent.insertBefore(trailingBlock, block.nextSibling);
      }
    }

    if (
      getNormalizedText(enclosingBlock).length === 0 &&
      !enclosingBlock.querySelector("img,br")
    ) {
      enclosingBlock.remove();
    }

    root.normalize();
    selectElementContents(selection, block);
    return true;
  }

  const fragment = range.extractContents();
  for (const nested of Array.from(
    fragment.querySelectorAll("p,div,h1,h2,h3,blockquote"),
  )) {
    unwrapElement(nested as HTMLElement);
  }

  const block = document.createElement(tagName);
  block.appendChild(fragment);
  range.insertNode(block);

  root.normalize();
  selectElementContents(selection, block);
  return true;
}
