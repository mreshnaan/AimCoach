//! Python difflib.SequenceMatcher(None, a, b).ratio() on characters. The analyser's name matching was
//! tuned with it, so the same algorithm (Ratcliff-Obershelp, no junk) is used. Names are short, so
//! Python's autojunk (only for 200+ items) never applies.
use std::collections::HashMap;

pub fn ratio(a: &str, b: &str) -> f64 {
    let (a, b): (Vec<char>, Vec<char>) = (a.chars().collect(), b.chars().collect());
    let total = a.len() + b.len();
    if total == 0 {
        return 1.0;
    }
    let mut b2j: HashMap<char, Vec<usize>> = HashMap::new();
    for (j, c) in b.iter().enumerate() {
        b2j.entry(*c).or_default().push(j);
    }
    let mut matched = 0;
    let mut queue = vec![(0, a.len(), 0, b.len())];
    while let Some((alo, ahi, blo, bhi)) = queue.pop() {
        let (i, j, k) = longest_match(&a, &b2j, alo, ahi, blo, bhi);
        if k > 0 {
            matched += k;
            if alo < i && blo < j {
                queue.push((alo, i, blo, j));
            }
            if i + k < ahi && j + k < bhi {
                queue.push((i + k, ahi, j + k, bhi));
            }
        }
    }
    2.0 * matched as f64 / total as f64
}

fn longest_match(a: &[char], b2j: &HashMap<char, Vec<usize>>, alo: usize, ahi: usize, blo: usize, bhi: usize)
    -> (usize, usize, usize) {
    let (mut besti, mut bestj, mut best) = (alo, blo, 0);
    let mut j2len: HashMap<usize, usize> = HashMap::new();
    for (i, c) in a.iter().enumerate().take(ahi).skip(alo) {
        let mut next = HashMap::new();
        for &j in b2j.get(c).map(Vec::as_slice).unwrap_or(&[]) {
            if j < blo {
                continue;
            }
            if j >= bhi {
                break;
            }
            let k = j.checked_sub(1).and_then(|p| j2len.get(&p)).copied().unwrap_or(0) + 1;
            next.insert(j, k);
            if k > best {
                (besti, bestj, best) = (i + 1 - k, j + 1 - k, k);
            }
        }
        j2len = next;
    }
    (besti, bestj, best)
}

#[cfg(test)]
mod tests {
    use super::ratio;

    #[test]
    fn matches_python_difflib() {
        for (a, b, want) in [("eurus", "urus", 0.888889), ("eurus", "burus", 0.8), ("fo1", "wasabinick", 0.0),
                             ("omen", "cmen", 0.75), ("abcd", "bcda", 0.75), ("sanzzz", "eurus", 0.181818)] {
            assert!((ratio(a, b) - want).abs() < 1e-6, "{a} {b}: {}", ratio(a, b));
        }
    }
}
