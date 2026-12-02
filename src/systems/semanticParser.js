// BATCH_03: ENGLISH_CREATION_ENGINE_V1 — Safe English Normalizer, Morphology/Compound Resolver,
// Meaning-First Local Semantic Parser (Zero LLM / Zero eval), AST Builder & Child-Friendly Feedback.

import {
  FUNCTION_WORDS,
  NUMBER_WORDS,
  WORD_ALIASES,
  REGISTERED_DERIVATIONS,
  REGISTERED_COMPOUNDS,
  RELATION_RULES,
  ALL_EXPRESSIONS,
  DICTIONARY_BY_ID,
  resolveNounEntry,
  resolveAttributeEntry,
  resolveV2NumberWord,
} from "../data/creationDictionary.js";
import { V2_SAFETY_BLOCKED_WORDS } from "../data/wordLibrary1000.js";

export const INPUT_LIMITS = Object.freeze({
  maxCharacters: 256,
  maxTokens: 32,
  maxAstDepth: 6,
  maxPreviewEntities: 32,
});

export const AST_TYPES = Object.freeze({
  ENTITY: "ENTITY",
  GROUP: "GROUP",
  RELATION: "RELATION",
  COMPOUND: "COMPOUND",
  MODIFY: "MODIFY",
  BEHAVIOR: "BEHAVIOR",
});

export function normalizeEnglishInput(raw) {
  if (typeof raw !== "string") {
    return { ok: false, reason: "INVALID_INPUT" };
  }
  if (raw.length > INPUT_LIMITS.maxCharacters) {
    return { ok: false, reason: "INPUT_TOO_LONG" };
  }
  const normalized = raw
    .normalize("NFKC")
    .toUpperCase()
    .replace(/[’‘]/g, "'")
    .replace(/[–—]/g, "-")
    .replace(/[.!?,]+$/g, "")
    .replace(/\+/g, " + ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) {
    return { ok: false, reason: "EMPTY_INPUT" };
  }
  // Strict allowlist: never strip dangerous script characters and keep executing!
  if (!/^[A-Z0-9' +\-]+$/.test(normalized)) {
    return { ok: false, reason: "UNSUPPORTED_INPUT" };
  }

  const rawTokens = normalized.split(" ");
  if (rawTokens.length > INPUT_LIMITS.maxTokens) {
    return { ok: false, reason: "TOO_MANY_TOKENS" };
  }

  const mapped = rawTokens.map((t) => WORD_ALIASES[t] || t);
  const tokens = [];
  for (let i = 0; i < mapped.length; i++) {
    if (mapped[i] === "NEXT" && mapped[i + 1] === "TO") {
      tokens.push("NEAR");
      i += 1;
    } else if (mapped[i] === "IN" && mapped[i + 1] === "FRONT" && mapped[i + 2] === "OF") {
      tokens.push("IN_FRONT_OF");
      i += 2;
    } else if (mapped[i] === "BELOW") {
      tokens.push("UNDER");
    } else if (mapped[i] === "OVER") {
      tokens.push("ABOVE");
    } else if (mapped[i] === "INSIDE" || mapped[i] === "INTO") {
      tokens.push("IN");
    } else if (mapped[i] === "ONTO") {
      tokens.push("ON");
    } else {
      tokens.push(mapped[i]);
    }
  }
  return { ok: true, original: raw, normalized, tokens };
}

export function parseQuantityToken(token) {
  if (Object.prototype.hasOwnProperty.call(NUMBER_WORDS, token)) {
    return NUMBER_WORDS[token];
  }
  const v2Num = resolveV2NumberWord(token);
  if (v2Num !== null) return v2Num;
  if (/^[0-9]+$/.test(token)) {
    const count = Number(token);
    if (Number.isSafeInteger(count) && count >= 1 && count <= INPUT_LIMITS.maxPreviewEntities) {
      return count;
    }
    return { overflow: true, value: count };
  }
  return null;
}

/**
 * Resolves explicit morphology/compound `+` patterns and known 2-word compounds (e.g. FISHING ROD)
 * into clean tokens plus metadata.
 */
function preprocessMorphologyAndCompounds(tokens) {
  const out = [];
  const morphologyNotes = [];
  let i = 0;
  while (i < tokens.length) {
    // Handle `A + B`
    if (i + 2 < tokens.length && tokens[i + 1] === "+") {
      const left = tokens[i];
      const right = tokens[i + 2];
      const key = `${left}+${right}`;

      if (right === "S" && resolveNounEntry(left)) {
        out.push({ kind: "PLURAL_MORPH", nounId: resolveNounEntry(left).entry.id });
        morphologyNotes.push({ rule: "PLURAL_S", from: key, result: `${left}S` });
        i += 3;
        continue;
      }
      if (REGISTERED_COMPOUNDS[key]) {
        const comp = REGISTERED_COMPOUNDS[key];
        out.push({ kind: "COMPOUND", compound: comp, parts: [left, right] });
        morphologyNotes.push({ rule: "COMPOUND", from: key, result: comp.canonical });
        i += 3;
        continue;
      }
      if (REGISTERED_DERIVATIONS[key]) {
        const der = REGISTERED_DERIVATIONS[key];
        out.push({ kind: "DERIVATION", derivation: der, parts: [left, right] });
        morphologyNotes.push({ rule: "DERIVATION", from: key, result: der.canonical });
        i += 3;
        continue;
      }
      return { ok: false, reason: "UNSUPPORTED_MORPHOLOGY", token: key };
    }

    // Handle 2-word compound "FISHING ROD"
    if (i + 1 < tokens.length && tokens[i] === "FISHING" && tokens[i + 1] === "ROD") {
      const comp = REGISTERED_COMPOUNDS["FISH+ROD"];
      out.push({ kind: "COMPOUND", compound: comp, parts: ["FISH", "ROD"] });
      i += 2;
      continue;
    }

    out.push(tokens[i]);
    i += 1;
  }
  return { ok: true, items: out, morphologyNotes };
}

function parseEntitySegment(items, depth = 1) {
  if (depth > INPUT_LIMITS.maxAstDepth) {
    return { ok: false, reason: "AST_DEPTH_EXCEEDED" };
  }
  if (!items || items.length === 0) {
    return { ok: false, reason: "MISSING_NOUN" };
  }

  const result = {
    type: AST_TYPES.ENTITY,
    nounId: null,
    semanticId: null,
    quantity: null,
    pluralRequested: false,
    attributes: [],
    behaviorExpressions: [],
    requiredKnowledgeIds: [],
    unsupportedComponents: [],
    isCompound: false,
    isDerivation: false,
  };

  for (const item of items) {
    if (typeof item === "object" && item !== null) {
      if (item.kind === "PLURAL_MORPH") {
        if (result.nounId !== null) return { ok: false, reason: "MULTIPLE_ENTITY_CANDIDATES" };
        result.nounId = item.nounId;
        result.semanticId = DICTIONARY_BY_ID[item.nounId]?.semanticId || item.nounId.toLowerCase();
        result.pluralRequested = true;
        result.requiredKnowledgeIds.push(item.nounId);
        continue;
      }
      if (item.kind === "COMPOUND") {
        if (result.nounId !== null) return { ok: false, reason: "MULTIPLE_ENTITY_CANDIDATES" };
        result.nounId = item.compound.id;
        result.semanticId = item.compound.semanticId;
        result.isCompound = true;
        result.compoundParts = item.parts;
        // Compound requires either the compound permission or both base part permissions
        for (const p of item.parts) {
          if (DICTIONARY_BY_ID[p]) result.requiredKnowledgeIds.push(p);
        }
        if (!item.compound.modelId) {
          result.unsupportedComponents.push({ id: item.compound.id, reason: "NO_MODEL_OR_ADAPTER" });
        }
        continue;
      }
      if (item.kind === "DERIVATION") {
        if (result.nounId !== null) return { ok: false, reason: "MULTIPLE_ENTITY_CANDIDATES" };
        result.nounId = item.derivation.canonical;
        result.semanticId = item.derivation.semanticId;
        result.meaningZhOverride = item.derivation.meaningZh;
        result.isDerivation = true;
        if (item.derivation.abstractOrUnimplemented) {
          result.unsupportedComponents.push({ id: item.derivation.canonical, reason: "ABSTRACT_OR_UNIMPLEMENTED" });
        }
        continue;
      }
    }

    const token = String(item);
    if (FUNCTION_WORDS.includes(token)) continue;

    const qty = parseQuantityToken(token);
    if (qty !== null) {
      if (typeof qty === "object" && qty.overflow) {
        return { ok: false, reason: "QUANTITY_EXCEEDED", max: INPUT_LIMITS.maxPreviewEntities };
      }
      if (result.quantity !== null) return { ok: false, reason: "AMBIGUOUS_QUANTITY" };
      result.quantity = qty;
      continue;
    }

    const attr = resolveAttributeEntry(token);
    if (attr) {
      // Avoid conflicting duplicate attribute of same type unless identical
      if (!result.attributes.some((a) => a.type === attr.attribute && a.value === attr.value)) {
        result.attributes.push({ type: attr.attribute, value: attr.value, id: attr.id });
      }
      result.requiredKnowledgeIds.push(attr.id);
      continue;
    }

    // Check registered abstract derivations typed directly (e.g. FARMER, PROTECTION)
    const directDer = Object.values(REGISTERED_DERIVATIONS).find((d) => d.canonical === token);
    if (directDer) {
      if (result.nounId !== null) return { ok: false, reason: "MULTIPLE_ENTITY_CANDIDATES" };
      result.nounId = directDer.canonical;
      result.semanticId = directDer.semanticId;
      result.meaningZhOverride = directDer.meaningZh;
      result.isDerivation = true;
      result.unsupportedComponents.push({ id: directDer.canonical, reason: "ABSTRACT_OR_UNIMPLEMENTED" });
      continue;
    }

    const noun = resolveNounEntry(token);
    if (noun) {
      if (result.nounId !== null) return { ok: false, reason: "MULTIPLE_ENTITY_CANDIDATES" };
      result.nounId = noun.entry.id;
      result.semanticId = noun.entry.semanticId;
      result.pluralRequested = Boolean(noun.plural);
      result.requiredKnowledgeIds.push(noun.entry.id);
      if (!noun.entry.modelId) {
        result.unsupportedComponents.push({ id: noun.entry.id, reason: "NO_MODEL_SUPPORTED" });
      }
      continue;
    }

    return { ok: false, reason: "UNKNOWN_COMPONENT", token };
  }

  if (!result.nounId) return { ok: false, reason: "MISSING_NOUN" };
  if (result.quantity === null) {
    result.quantity = result.pluralRequested ? 2 : 1;
  }
  // Canonicalize attribute order (SIZE then COLOR) so BIG RED HOUSE === RED BIG HOUSE
  result.attributes.sort((a, b) => a.type.localeCompare(b.type) || a.value.localeCompare(b.value));
  result.requiredKnowledgeIds = [...new Set(result.requiredKnowledgeIds)];
  return { ok: true, ast: result };
}

function matchDeepSeaExpression(items) {
  // Only match string tokens at prefix/suffix
  for (const ex of ALL_EXPRESSIONS) {
    if (ex.matchPrefix) {
      const pref = ex.matchPrefix;
      const startsFull = items.length > pref.length && pref.every((t, idx) => items[idx] === t);
      const noArt = ex.optionalArticle && pref[0] === "A" ? pref.slice(1) : null;
      const startsNoArt = noArt && items.length > noArt.length && noArt.every((t, idx) => items[idx] === t);
      if (startsFull) {
        return { expression: ex, remaining: items.slice(pref.length) };
      }
      if (startsNoArt) {
        return { expression: ex, remaining: items.slice(noArt.length) };
      }
    }
    if (ex.matchSuffix) {
      const suf = ex.matchSuffix;
      if (items.length > suf.length) {
        const start = items.length - suf.length;
        if (suf.every((t, idx) => items[start + idx] === t)) {
          return { expression: ex, remaining: items.slice(0, start) };
        }
      }
    }
  }
  return null;
}

export function computeSemanticSignature(ast) {
  if (!ast) return "";
  if (ast.type === AST_TYPES.ENTITY) {
    const attrs = (ast.attributes || []).map((a) => `${a.type}=${a.value}`).sort().join(",");
    const exprs = (ast.behaviorExpressions || []).map((e) => e.id).sort().join(",");
    return `E:${ast.nounId}:Q${ast.quantity}:A[${attrs}]:B[${exprs}]`;
  }
  if (ast.type === AST_TYPES.BEHAVIOR) {
    return `BEH:${ast.expressionId}(${computeSemanticSignature(ast.target)})`;
  }
  if (ast.type === AST_TYPES.RELATION) {
    const extra = ast.origin ? `:FROM(${computeSemanticSignature(ast.origin)})` : "";
    return `REL:${ast.relationId}(${computeSemanticSignature(ast.subject)}->${computeSemanticSignature(ast.target)})${extra}`;
  }
  return JSON.stringify(ast);
}

function formatCanonicalEnglish(ast) {
  if (ast.type === AST_TYPES.ENTITY) {
    const attrs = (ast.attributes || []).map((a) => a.value).join(" ");
    const entry = DICTIONARY_BY_ID[ast.nounId];
    const baseName = entry?.spelling || ast.nounId;
    const isPlural = ast.quantity > 1;
    let nounWord = baseName;
    if (isPlural) {
      if (baseName === "CITY") nounWord = "CITIES";
      else if (baseName === "FISH") nounWord = "FISH";
      else nounWord = `${baseName}S`;
    }
    const qtyWord = isPlural
      ? (Object.entries(NUMBER_WORDS).find(([, v]) => v === ast.quantity)?.[0] || String(ast.quantity))
      : "";
    return [qtyWord, attrs, nounWord].filter(Boolean).join(" ");
  }
  if (ast.type === AST_TYPES.BEHAVIOR) {
    const ex = ALL_EXPRESSIONS.find((e) => e.id === ast.expressionId);
    const targetStr = formatCanonicalEnglish(ast.target);
    if (ex?.matchPrefix) return `${ex.matchPrefix.join(" ")} ${targetStr}`;
    if (ex?.matchSuffix) return `${targetStr} ${ex.matchSuffix.join(" ")}`;
    return targetStr;
  }
  if (ast.type === AST_TYPES.RELATION) {
    if (ast.origin) {
      return `${formatCanonicalEnglish(ast.subject)} FROM ${formatCanonicalEnglish(ast.origin)} TO ${formatCanonicalEnglish(ast.target)}`;
    }
    return `${formatCanonicalEnglish(ast.subject)} ${ast.relationId} ${formatCanonicalEnglish(ast.target)}`;
  }
  return "";
}

function formatFriendlyInterpretationZh(ast) {
  if (ast.type === AST_TYPES.ENTITY) {
    const entry = DICTIONARY_BY_ID[ast.nounId];
    const nounZh = ast.meaningZhOverride || entry?.meaningZh || ast.nounId;
    const attrZh = (ast.attributes || []).map((a) => DICTIONARY_BY_ID[a.id]?.meaningZh || a.value).join("");
    const qtyZh = ast.quantity > 1 ? `${ast.quantity}个` : "1个";
    return `${qtyZh}${attrZh}${nounZh}`;
  }
  if (ast.type === AST_TYPES.BEHAVIOR) {
    const ex = ALL_EXPRESSIONS.find((e) => e.id === ast.expressionId);
    return `${ex?.meaningZh?.replace("……", "") || ""}${formatFriendlyInterpretationZh(ast.target)}`;
  }
  if (ast.type === AST_TYPES.RELATION) {
    const relZh = RELATION_RULES[ast.relationId]?.meaningZh || ast.relationId;
    if (ast.origin) {
      return `从${formatFriendlyInterpretationZh(ast.origin)}到${formatFriendlyInterpretationZh(ast.target)}的${formatFriendlyInterpretationZh(ast.subject)}`;
    }
    return `${formatFriendlyInterpretationZh(ast.subject)}（${relZh}）${formatFriendlyInterpretationZh(ast.target)}`;
  }
  return "";
}

/**
 * Main meaning-first semantic parser:
 * Input -> Normalize -> Morphology/Compounds -> Deep-Sea Expressions -> Spatial Relations -> Entity AST.
 */
export function parseEnglishExpression(raw) {
  const norm = normalizeEnglishInput(raw);
  if (!norm.ok) {
    return {
      ok: false,
      reason: norm.reason,
      feedbackZh: norm.reason === "INPUT_TOO_LONG" || norm.reason === "TOO_MANY_TOKENS"
        ? "这段表达有点太长啦，试着简短一点吧。"
        : "我还不认识这个表达，试试词典里的英语单词吧。",
    };
  }

  if (norm.tokens.some((t) => V2_SAFETY_BLOCKED_WORDS.includes(t))) {
    return {
      ok: false,
      reason: "SAFETY_BLOCKED",
      feedbackZh: "该词条仅用于英语词汇学习，游戏内不制作武器类物品。",
    };
  }
  const prep = preprocessMorphologyAndCompounds(norm.tokens);
  if (!prep.ok) {
    return {
      ok: false,
      reason: prep.reason,
      token: prep.token,
      feedbackZh: "我还不认识这个构词组合，试试词典里的基础词根吧。",
    };
  }

  const items = prep.items;

  // 1. Check deep-sea complete expression patterns first (whole expression = 1 knowledge ID!)
  const exprMatch = matchDeepSeaExpression(items);
  if (exprMatch) {
    const targetRes = parseEntitySegment(exprMatch.remaining, 2);
    if (!targetRes.ok) {
      return { ok: false, reason: targetRes.reason, feedbackZh: "请告诉我想让哪个物体拥有这个奇妙动作吧！" };
    }
    const ast = {
      type: AST_TYPES.BEHAVIOR,
      expressionId: exprMatch.expression.id,
      behaviorModuleId: exprMatch.expression.behaviorModuleId,
      runtimeMode: exprMatch.expression.runtimeMode,
      conditionId: exprMatch.expression.conditionId || null,
      implementationStatus: exprMatch.expression.implementationStatus,
      target: targetRes.ast,
      // Requires ONLY the complete expression ID + target entity's required knowledge (NOT A/DANCE/ING!)
      requiredKnowledgeIds: [...new Set([exprMatch.expression.id, ...targetRes.ast.requiredKnowledgeIds])],
      unsupportedComponents: [
        ...targetRes.ast.unsupportedComponents,
        ...(exprMatch.expression.implementationStatus !== "AVAILABLE"
          ? [{ id: exprMatch.expression.id, reason: exprMatch.expression.implementationStatus }]
          : []),
      ],
    };
    return {
      ok: true,
      original: norm.original,
      normalized: norm.normalized,
      ast,
      semanticSignature: computeSemanticSignature(ast),
      canonicalExpression: formatCanonicalEnglish(ast),
      interpretationZh: formatFriendlyInterpretationZh(ast),
      requiredKnowledgeIds: ast.requiredKnowledgeIds,
      unsupportedComponents: ast.unsupportedComponents,
      morphologyNotes: prep.morphologyNotes,
      feedbackZh: `你想创造「${formatFriendlyInterpretationZh(ast)}」！`,
    };
  }

  // 2. Check directional `X FROM A TO B`
  const fromIdx = items.indexOf("FROM");
  const toIdx = items.indexOf("TO");
  if (fromIdx > 0 && toIdx > fromIdx + 1 && toIdx < items.length - 1) {
    const subRes = parseEntitySegment(items.slice(0, fromIdx), 2);
    const oriRes = parseEntitySegment(items.slice(fromIdx + 1, toIdx), 2);
    const tgtRes = parseEntitySegment(items.slice(toIdx + 1), 2);
    if (subRes.ok && oriRes.ok && tgtRes.ok) {
      const ast = {
        type: AST_TYPES.RELATION,
        relationId: "TO",
        operation: RELATION_RULES.TO.operation,
        subject: subRes.ast,
        origin: oriRes.ast,
        target: tgtRes.ast,
        requiredKnowledgeIds: [...new Set(["FROM", "TO", ...subRes.ast.requiredKnowledgeIds, ...oriRes.ast.requiredKnowledgeIds, ...tgtRes.ast.requiredKnowledgeIds])],
        unsupportedComponents: [...subRes.ast.unsupportedComponents, ...oriRes.ast.unsupportedComponents, ...tgtRes.ast.unsupportedComponents],
      };
      return {
        ok: true,
        original: norm.original,
        normalized: norm.normalized,
        ast,
        semanticSignature: computeSemanticSignature(ast),
        canonicalExpression: formatCanonicalEnglish(ast),
        interpretationZh: formatFriendlyInterpretationZh(ast),
        requiredKnowledgeIds: ast.requiredKnowledgeIds,
        unsupportedComponents: ast.unsupportedComponents,
        morphologyNotes: prep.morphologyNotes,
        feedbackZh: `你想创造「${formatFriendlyInterpretationZh(ast)}」！`,
      };
    }
  }

  // 3. Check binary spatial relation (`ON`, `IN`, `UNDER`, `NEAR`, `WITH`, `TO`, `FROM`)
  const relIndices = [];
  for (let idx = 0; idx < items.length; idx++) {
    if (typeof items[idx] === "string" && RELATION_RULES[items[idx]]) {
      relIndices.push(idx);
    }
  }
  if (relIndices.length > 1) {
    return { ok: false, reason: "AST_DEPTH_OR_MULTI_RELATION_UNSUPPORTED", feedbackZh: "一次先用一个空间介词组合吧！" };
  }
  if (relIndices.length === 1) {
    const rIdx = relIndices[0];
    const relId = items[rIdx];
    const leftRes = parseEntitySegment(items.slice(0, rIdx), 2);
    const rightRes = parseEntitySegment(items.slice(rIdx + 1), 2);
    if (!leftRes.ok || !rightRes.ok) {
      return {
        ok: false,
        reason: !leftRes.ok ? leftRes.reason : rightRes.reason,
        feedbackZh: "空间组合需要前后两个物体哦，比如 APPLE ON TABLE。",
      };
    }
    const ast = {
      type: AST_TYPES.RELATION,
      relationId: relId,
      operation: RELATION_RULES[relId].operation,
      subject: leftRes.ast,
      target: rightRes.ast,
      requiredKnowledgeIds: [...new Set([relId, ...leftRes.ast.requiredKnowledgeIds, ...rightRes.ast.requiredKnowledgeIds])],
      unsupportedComponents: [...leftRes.ast.unsupportedComponents, ...rightRes.ast.unsupportedComponents],
    };
    return {
      ok: true,
      original: norm.original,
      normalized: norm.normalized,
      ast,
      semanticSignature: computeSemanticSignature(ast),
      canonicalExpression: formatCanonicalEnglish(ast),
      interpretationZh: formatFriendlyInterpretationZh(ast),
      requiredKnowledgeIds: ast.requiredKnowledgeIds,
      unsupportedComponents: ast.unsupportedComponents,
      morphologyNotes: prep.morphologyNotes,
      feedbackZh: `你想创造「${formatFriendlyInterpretationZh(ast)}」！`,
    };
  }

  // 4. Single entity expression
  const entRes = parseEntitySegment(items, 1);
  if (!entRes.ok) {
    return {
      ok: false,
      reason: entRes.reason,
      token: entRes.token,
      feedbackZh: entRes.reason === "QUANTITY_EXCEEDED"
        ? `一次最多预览 ${INPUT_LIMITS.maxPreviewEntities} 个物体哦！`
        : "我还不认识这个表达，试试词典里的英语单词吧。",
    };
  }

  return {
    ok: true,
    original: norm.original,
    normalized: norm.normalized,
    ast: entRes.ast,
    semanticSignature: computeSemanticSignature(entRes.ast),
    canonicalExpression: formatCanonicalEnglish(entRes.ast),
    interpretationZh: formatFriendlyInterpretationZh(entRes.ast),
    requiredKnowledgeIds: entRes.ast.requiredKnowledgeIds,
    unsupportedComponents: entRes.ast.unsupportedComponents,
    morphologyNotes: prep.morphologyNotes,
    feedbackZh: `你想创造「${formatFriendlyInterpretationZh(entRes.ast)}」！`,
  };
}
