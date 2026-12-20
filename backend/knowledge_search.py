"""Local passage retrieval. Every result is bound to its actual source text."""
from collections import Counter
from dataclasses import dataclass
from math import log
import re
import unicodedata

from knowledge_documents import Document, Passage

EMPTY = "I couldn’t find an answer in the selected documents."
STOP = set("""
a an the and or it in on for by from to as at of about each per our their my your with if
this that there then these those its them all we you they me us i into so is was were be
are can may could should must would will do does did have has had how who whose which what
why when where much many often long any get got need needs needed happen happens happening
please show find give explain describe calculate calculated calculating work works
according based use using used say says out during company roshan sdn bhd procedure procedures
policy process required requirements require requires supposed new employee employees rule rules
steps correct take make only also rm does actually normal normally here s t applicable perform performed doing
handle handling go condition conditions detail details include includes defined occur occurs
""".split())
FORMS = {
    "approve": "approves approved approving approval approvals authorise authorises authorised authorisation authorize authorizes authorized authorization",
    "count": "counts counted counting",
    "adjust": "adjusts adjusting adjustments adjustment adjusted",
    "time": "times",
    "trigger": "triggers trigger triggered causes cause",
    "buyer": "buyers",
    "dispute": "disputed disputes",
    "place": "placing placed places",
    "tag": "tags tagged tagging",
    "start": "starts starting started begin begins",
    "end": "ended ends finish finishes",
    "open": "opens opened opening",
    "close": "closes closed closing",
    "belong": "belongs belonging",
    "order": "orders ordering ordered po pos",
    "purchase": "purchasing purchases purchased",
    "request": "requests requesting requested",
    "price": "pricing priced prices",
    "piece": "pieces units unit items item",
    "week": "weekly weeks",
    "day": "days daily",
    "quantity": "quantities qty",
    "minimum": "min",
    "above": "over exceeding exceeds exceed",
    "below": "under",
    "late": "delayed delays delay overdue",
    "delivery": "deliveries delivered delivering deliver",
    "change": "changes changing changed increase increased increases",
    "supplier": "suppliers vendor vendors",
    "cost": "costs costing",
    "replenish": "replenishment replenishing",
    "inspect": "inspection inspections inspecting inspected check checks checking checked",
    "hold": "held holds holding quarantined quarantine",
    "sample": "samples sampling",
    "fail": "failed fails failing failure",
    "lot": "lots batch batches",
    "carton": "cartons box boxes",
    "damage": "damaged damages",
    "return": "returns returned returning",
    "confirm": "confirmation confirmations confirmed confirms",
    "record": "recorded records recording",
    "notify": "notified inform informed contact alert tell",
    "differ": "differs discrepancies discrepancy mismatch mismatches",
    "unfilled": "unmet unfulfilled",
    "receive": "received receiving receipt receipts arrive arrives arrival",
    "pay": "payment paid payments",
    "available": "availability",
    "ship": "shipping shipped",
    "stock": "stocks",
    "december": "dec",
    "june": "jun",
    "owner": "owns owned",
}
ALIASES = {word: root for root, variants in FORMS.items() for word in variants.split()}
SOFT = set("stock inventory purchase order supplier quality piece record product example day week time quantity goods physical buyer place "
           "inspect work above below request notify document file details information usual staff size".split())


def tokens(text):
    text = unicodedata.normalize("NFKC", text).casefold().replace("’", "'")
    text = re.sub(r"(?<=\d),(?=\d{3}\b)", "", text)
    text = re.sub(r"\brm\s*(\d{4,})", r"rm \1", text)
    text = re.sub(r"\b(rm|pur|inv|qua|sup)\s+(\d{2,3})\b", r"\1-\2", text)
    text = re.sub(r"\bmore than\b", "above", text)
    text = re.sub(r"\b(?:do(?: not|n't)|does(?: not|n't)) match\b", "differ", text)
    text = re.sub(r"\b(?:what|which) (?:information|items|details) (?:is |are )?(?:included |needed )?(?:in|on)\b", "", text)
    text = re.sub(r"\bat least\b", "minimum", text)
    text = re.sub(r"\btell me\b", "", text)
    words = re.findall(r"[^\W_]+(?:-\d+)*", text)
    return tuple(ALIASES.get(w, w) for w in words if w not in STOP)


@dataclass(frozen=True)
class Match:
    document: Document
    passage: Passage
    score: float

    @property
    def reference(self):
        p = self.passage
        return " · ".join(x for x in (self.document.name, p.heading, p.location) if x)


def pairs(seq):
    return set(zip(seq, seq[1:]))


def retrieve(docs, query, *, search=False, limit=5):
    """Weight rarer terms and ordered phrases. Chat uses stricter coverage than browsing."""
    words = tokens(query)
    wanted = set(words)
    phrase = " ".join(query.casefold().split())
    if not phrase or (not wanted and not search):
        return []
    candidates = []
    freq = Counter()
    total = 0
    frequency = "how often" in phrase
    query_pairs = pairs(words)
    for doc in docs:
        topic = set(tokens(doc.title+" "+doc.name))
        if doc.shared:
            topic.update(tokens(doc.passages[0].text))
        for p in doc.passages:
            total += 1
            seq = tokens(p.text)
            body = wanted.intersection(seq)
            exact = search and phrase in p.text.casefold()
            # Titles and headings are useful context, but do not answer a question alone.
            if not body and not exact:
                continue
            context = (topic | set(tokens(p.heading))) & wanted - body
            freq.update(body | context)
            candidates.append((doc,p,seq,body,context,exact))
    if not candidates:
        return []
    weights = {t:1+log((total+1)/(freq[t]+1)) for t in wanted}
    scored = []
    for doc,p,seq,body,context,exact in candidates:
        if not search:
            unseen = wanted - body - context
            # Subject and authority must be supported by the passage. A document
            # title about release cannot turn hold instructions into release rules.
            if "release" in wanted and "release" not in body:
                continue
            if ("approve" in wanted and "stock" in wanted and "stock" not in body
                    and not wanted.intersection({"adjust", "order", "purchase"})):
                continue
            if frequency and not re.search(
                    r"\b(?:\w+day|daily|weekly|monthly|annually|every|each|once|twice|per)\b",
                    p.text+" "+p.heading,re.I):
                continue
            coverage = len(body | context)/len(wanted)
            if unseen - SOFT or (coverage < .65 and not (
                    coverage >= .5 and (frequency or body-SOFT))):
                continue
            if "place" in wanted and "order" in wanted and "place" not in body:
                if "prepar" not in p.heading.casefold() and "prepar" not in p.text.casefold():
                    continue
            if "week" in unseen or ("time" in unseen and "lead" in wanted):
                continue
            if p.text == p.heading or p.text == doc.title:
                continue
            if not (body - SOFT) and wanted - SOFT - body:
                continue
            if re.search(r"\bhow (?:many|much)\b", query, re.I) and not re.search(
                    r"\d|\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten)\b",p.text,re.I):
                continue
        score = sum(weights[t] for t in body) + .38*sum(weights[t] for t in context)
        score += 2.6*len(query_pairs & pairs(seq))
        score += 3.6*len(query_pairs & pairs(tokens(p.heading)))
        score += .65*len(set(seq[:6]) & body)
        score += .75*sum(min(seq.count(t)-1, 2) for t in body)
        score += .6*len(set(tokens(p.heading)) & wanted)
        if not search:
            score += 1.2*len(set(tokens(doc.title)) & body)
            if (p.heading.casefold().startswith("example") and "example" not in wanted
                    and not any(any(c.isdigit() for c in t) for t in wanted)):
                score -= 2.5
            if re.search(r"\b(when|how often)\b", query, re.I) and re.search(
                    r"\b(?:\w+day|daily|weekly|monthly|every|before|after|when|within|morning)\b",p.text,re.I):
                score += 4 if re.search(r"\b(?:\w+day|daily|weekly|monthly|every|when|within|morning)\b",p.text,re.I) else 2
            if "place" in wanted and "order" in wanted:
                score += 3*bool(re.search(r"\b(?:send|submit|place)\b",p.text,re.I))
            if "who" in query.casefold().split() and re.search(
                    r"\b(?:Manager|Supervisor|buyer|inspector|storekeeper|officer|lead)\b",p.text,re.I):
                score += 3
            if re.search(r"\bhow (?:many|much)\b",query,re.I):
                score += min(2, len(re.findall(r"\b\d+\b",p.text))*.5)
            if re.search(r"\bcalculate\b",query,re.I):
                definition = re.search(r"\b(?:to find|to get)\b(.*)",p.text,re.I)
                if definition:
                    score += 2*len(wanted.intersection(tokens(definition[1])))
        # Prefer a direct mention in a short rule to a passing mention in a long example.
        score /= 1 + .004*len(seq)
        if exact:
            score += 50
        scored.append(Match(doc, p, score))
    return sorted(scored, key=lambda m:-m.score)[:limit]
