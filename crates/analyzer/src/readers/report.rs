//! The death screen: "KILLED BY <agent>", the killer's name on a red bar, then the combat report table
//! (your damage | opponent name | their damage to you), then the ability list.
use std::sync::LazyLock;

use regex::Regex;

use super::names::{agent_name, is_name};
use super::{DeathReport, Opponent};

/// OCR item as (text, x, y), with x and y as 0..1 of the panel.
type Item = (String, f64, f64);

const ROW_GAP: f64 = 0.07; // a value belongs to the name row it sits on or just above...
const ROW_BELOW: f64 = 0.035; // ...or at most this far below it
const NAME_COLUMN: (f64, f64) = (0.35, 0.75);
const LEFT_COLUMN: f64 = 0.3; // your damage; right of the names is theirs
const KILLER_MAX_X: f64 = 0.6;

static KILLED_BY: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?i)KILLED\s*BY\s*").unwrap());
// The first letter is often misread (DUTGOING, QUTGOING, lNCOMING); a misread header must not become a name.
static HEADER: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?i)COMBAT\s*REPORT|UTGOING|NCOMING").unwrap());
static FOOTER: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)^(TIME|ABILITY|AMOUNT)$|ROUND\s*ONGOING|SHOW\s*/?\s*HIDE").unwrap());

fn in_name_column(x: f64) -> bool {
    NAME_COLUMN.0 < x && x < NAME_COLUMN.1
}

fn is_digits(t: &str) -> bool {
    !t.is_empty() && t.chars().all(|c| c.is_ascii_digit())
}

/// Death screen OCR items -> the report, or None when this is not a death screen.
pub fn death_report(items: &[Item]) -> Option<DeathReport> {
    let title = items.iter().find(|(t, _, _)| KILLED_BY.is_match(t)).map(|(t, _, _)| t.as_str());
    let header_ys: Vec<f64> = items.iter().filter(|(t, _, _)| HEADER.is_match(t)).map(|i| i.2).collect();
    if title.is_none() && header_ys.is_empty() {
        return None; // the title can be cut off or hidden; the table header alone is enough
    }
    let agent = KILLED_BY.replace_all(title.unwrap_or(""), "").trim().to_string();
    let first_header = header_ys.iter().copied().fold(1.0, f64::min);
    let header_y = if header_ys.is_empty() { 1.0 } else { header_ys.iter().copied().fold(f64::MIN, f64::max) };
    let footer_y = items.iter().filter(|(t, _, y)| *y > header_y && FOOTER.is_match(t)).map(|i| i.2).fold(1.0, f64::min);
    let table: Vec<&Item> = items.iter().filter(|(t, _, y)| header_y < *y && *y < footer_y && !HEADER.is_match(t)).collect();
    Some(DeathReport {
        t: 0.0,
        killer_agent: (!agent.is_empty()).then(|| agent_name(&agent)),
        killer: killer(items, first_header),
        opponents: opponents(&table),
    })
}

/// The killer's name: the lowest name above the table, on the left of the panel (first wins ties).
fn killer(items: &[Item], header_y: f64) -> Option<String> {
    let mut best: Option<(&str, f64)> = None;
    for (t, x, y) in items {
        let candidate = *y < header_y && *x < KILLER_MAX_X && is_name(t) && !t.to_uppercase().contains("KILLED")
            && !HEADER.is_match(t);
        if candidate && best.map_or(true, |(_, by)| *y > by) {
            best = Some((t, *y));
        }
    }
    best.map(|(t, _)| t.to_string())
}

/// Table rows: one per opponent name, with the damage numbers and KILLED marks placed on the nearest row.
fn opponents(table: &[&Item]) -> Vec<Opponent> {
    let mut names: Vec<(f64, &str)> =
        table.iter().filter(|(t, x, _)| in_name_column(*x) && is_name(t)).map(|(t, _, y)| (*y, t.as_str())).collect();
    names.sort_by(|a, b| a.0.total_cmp(&b.0).then(a.1.cmp(b.1)));
    let mut rows: Vec<Opponent> = names.iter()
        .map(|(_, t)| Opponent { name: t.to_string(), dealt: None, taken: None, you_killed: false, killed_you: false })
        .collect();
    for (t, x, y) in table {
        let is_mark = t.to_uppercase().contains("KILLED");
        if in_name_column(*x) || !(is_digits(t) || is_mark) {
            continue;
        }
        if let Some(i) = nearest_row(&names, *y) {
            place(&mut rows[i], t, *x < LEFT_COLUMN);
        }
    }
    rows
}

fn nearest_row(names: &[(f64, &str)], y: f64) -> Option<usize> {
    names.iter().enumerate()
        .map(|(i, (ny, _))| (ny - y, i))
        .filter(|(d, _)| (-ROW_BELOW..=ROW_GAP).contains(d))
        .min_by(|a, b| a.0.abs().total_cmp(&b.0.abs()))
        .map(|(_, i)| i)
}

/// A number is damage (left = dealt by you, right = taken); KILLED / KILLED YOU marks who died.
fn place(row: &mut Opponent, text: &str, left: bool) {
    if is_digits(text) {
        let slot = if left { &mut row.dealt } else { &mut row.taken };
        if matches!(slot, None | Some(0)) {
            *slot = text.parse().ok(); // a later reading replaces a missing or zero one (Python's `or`)
        }
    } else if left {
        row.you_killed = true;
    } else {
        row.killed_you = true;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn it(t: &str, x: f64, y: f64) -> Item {
        (t.to_string(), x, y)
    }

    #[test]
    fn reads_killer_and_table() {
        let items = [it("KILLEDBYFADE", 0.51, 0.26), it("08", 0.22, 0.47), it("QwQkern126", 0.15, 0.52),
            it("Genio", 0.93, 0.52), it("OUTGOING", 0.12, 0.59), it("COMBATREPORT", 0.50, 0.59),
            it("INCOMING", 0.89, 0.59), it("113", 0.13, 0.69), it("255", 0.89, 0.67), it("QwQkern126", 0.56, 0.72),
            it("KILLEDYOU", 0.88, 0.72), it("195", 0.13, 0.80), it("KILLED", 0.13, 0.85), it("Heng Funny", 0.56, 0.85),
            it("[N]SHOW/HIDE REPORT [MB3]TOGGLEMOUSECURSOR", 0.51, 0.92)];
        let r = death_report(&items).unwrap();
        assert_eq!(r.killer_agent.as_deref(), Some("Fade"));
        assert_eq!(r.killer.as_deref(), Some("QwQkern126"));
        assert_eq!(r.opponents[0], Opponent { name: "QwQkern126".into(), dealt: Some(113), taken: Some(255),
                                              you_killed: false, killed_you: true });
        assert_eq!((r.opponents[1].name.as_str(), r.opponents[1].dealt, r.opponents[1].you_killed),
                   ("Heng Funny", Some(195), true));
    }

    #[test]
    fn without_title_uses_table() {
        let items = [it("WasabiNick", 0.10, 0.17), it("UwU", 0.95, 0.17), it("OUTGOING", 0.08, 0.23),
            it("COMBAT REPORT", 0.50, 0.23), it("INCOMING", 0.92, 0.23), it("39", 0.12, 0.31), it("144", 0.90, 0.31),
            it("WasabiNick", 0.55, 0.34), it("KILLEDYOU", 0.92, 0.34), it("156", 0.12, 0.38), it("KILLED", 0.12, 0.42),
            it("Heng Funny", 0.55, 0.42)];
        let r = death_report(&items).unwrap();
        assert_eq!((r.killer_agent, r.killer.as_deref()), (None, Some("WasabiNick")));
        assert!(r.opponents[0].killed_you);
        assert_eq!(r.opponents[0].taken, Some(144));
    }

    #[test]
    fn misread_header_is_not_the_killer() {
        let items = [it("KILLEDBYJETT", 0.5, 0.10), it("DaglokKING", 0.15, 0.17), it("DUTGOING", 0.08, 0.225),
            it("COMBAT REPORT", 0.50, 0.23), it("lNCOMING", 0.92, 0.226), it("140", 0.90, 0.31),
            it("DaglokKING", 0.55, 0.31), it("KILLEDYOU", 0.92, 0.31)];
        let r = death_report(&items).unwrap();
        assert_eq!(r.killer.as_deref(), Some("DaglokKING"));
        assert_eq!(r.opponents.iter().map(|o| o.name.as_str()).collect::<Vec<_>>(), vec!["DaglokKING"]);
    }

    #[test]
    fn none_without_panel() {
        assert_eq!(death_report(&[it("Eurus", 0.5, 0.5), it("28", 0.1, 0.1)]), None);
    }
}
