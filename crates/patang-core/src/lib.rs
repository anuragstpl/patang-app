//! Patang core: the skies (levels), the rival kite flyers in each, the daily festival sky,
//! scoring, coins, the kite collection, string and kite upgrades, and the player's progress.
//! The flying itself (wind, strings crossing, cutting) happens on screen; the screens report
//! how a round went and the core decides what it was worth.

mod rng;

use rng::{seed_of, Rng};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

/// A kite design in the collection. Patterns are drawn by the screens.
#[derive(Clone, Copy)]
pub struct Design {
    pub id: u32,
    pub name: &'static str,
    pub pattern: &'static str,
    pub c1: &'static str,
    pub c2: &'static str,
    pub price: u32,
}

pub const KITES: [Design; 12] = [
    Design { id: 1, name: "Marigold", pattern: "split", c1: "#F59E0B", c2: "#DC2626", price: 0 },
    Design { id: 2, name: "Sky Pearl", pattern: "circle", c1: "#38BDF8", c2: "#FFFFFF", price: 120 },
    Design { id: 3, name: "Peacock", pattern: "eye", c1: "#0F766E", c2: "#2563EB", price: 200 },
    Design { id: 4, name: "Chequer", pattern: "check", c1: "#1F2937", c2: "#F9FAFB", price: 260 },
    Design { id: 5, name: "Rose Band", pattern: "band", c1: "#EC4899", c2: "#FDE68A", price: 320 },
    Design { id: 6, name: "Moonrise", pattern: "moon", c1: "#312E81", c2: "#F8FAFC", price: 400 },
    Design { id: 7, name: "Sunburst", pattern: "sun", c1: "#F97316", c2: "#FEF3C7", price: 480 },
    Design { id: 8, name: "Parrot", pattern: "split", c1: "#16A34A", c2: "#FACC15", price: 560 },
    Design { id: 9, name: "Lotus", pattern: "lotus", c1: "#DB2777", c2: "#FBCFE8", price: 650 },
    Design { id: 10, name: "Night Star", pattern: "star", c1: "#0B1026", c2: "#FDE047", price: 750 },
    Design { id: 11, name: "Saffron Stripes", pattern: "stripes", c1: "#EA580C", c2: "#FFFFFF", price: 850 },
    Design { id: 12, name: "Royal Border", pattern: "border", c1: "#7C3AED", c2: "#FCD34D", price: 1000 },
];

fn design(id: u32) -> Option<&'static Design> {
    KITES.iter().find(|d| d.id == id)
}

const NAMES: [&str; 12] = ["Pappu", "Chintu", "Raju", "Munna", "Golu", "Bablu", "Tinku", "Sonu", "Bunty", "Guddu", "Pinky", "Dolly"];
const STYLES: [&str; 5] = ["morning", "noon", "golden", "dusk", "night"];
const PLACES: [&str; 5] = ["Old City Terrace", "Pol Rooftops", "Riverfront Roofs", "Fort Walls", "Lantern Night"];

/// Upgrades: (name, prices for each next level).
const UPGRADES: [(&str, &[u32]); 3] = [
    ("string", &[100, 220, 400, 650, 1000]),
    ("agility", &[80, 180, 320, 520, 800]),
    ("spare", &[300, 700]),
];

pub fn price(what: &str, have: u32) -> Option<u32> {
    let (_, p) = UPGRADES.iter().find(|(w, _)| *w == what)?;
    p.get(have as usize).copied()
}

#[derive(Serialize, Deserialize, Default, Clone, Copy)]
pub struct Upgrades {
    pub string: u32,
    pub agility: u32,
    pub spare: u32,
}

impl Upgrades {
    fn get(&self, w: &str) -> Option<u32> {
        match w {
            "string" => Some(self.string),
            "agility" => Some(self.agility),
            "spare" => Some(self.spare),
            _ => None,
        }
    }
}

#[derive(Serialize, Clone, Debug)]
pub struct Rival {
    pub name: String,
    pub pattern: String,
    pub c1: String,
    pub c2: String,
    /// Cutting power of the rival's string (the player's starts at 1.0).
    pub grade: f64,
    /// 0..1: how quick and how keen to attack.
    pub skill: f64,
    /// Where the rival stands, -1 (far left) .. 1 (far right).
    pub anchor: f64,
    /// Preferred height of the kite, 0 (low) .. 1 (high).
    pub height: f64,
    /// Distance from the camera, 0 (near) .. 1 (far).
    pub depth: f64,
}

#[derive(Serialize, Clone, Debug)]
pub struct Me {
    pub grade: f64,
    pub agility: f64,
    pub spares: u32,
    pub pattern: String,
    pub c1: String,
    pub c2: String,
}

#[derive(Serialize, Clone, Debug)]
pub struct Sky {
    /// Level number, or 0 for the daily festival sky.
    pub n: u32,
    pub name: String,
    pub style: String,
    /// Wind strength (-1..1, sign = direction).
    pub wind: f64,
    /// Seconds in the round.
    pub time: f64,
    pub rivals: Vec<Rival>,
    pub me: Me,
    pub date: Option<String>,
}

fn rivals_for(n: u32) -> usize {
    match n {
        0..=1 => 1,
        2..=3 => 2,
        4..=6 => 3,
        7..=10 => 4,
        _ => 5,
    }
}

fn me(save: &Save) -> Me {
    let d = design(save.kite).unwrap_or(&KITES[0]);
    Me {
        grade: 1.0 + 0.25 * save.up.string as f64,
        agility: 1.0 + 0.08 * save.up.agility as f64,
        spares: save.up.spare,
        pattern: d.pattern.into(),
        c1: d.c1.into(),
        c2: d.c2.into(),
    }
}

fn make_rivals(r: &mut Rng, count: usize, grade: f64, skill: f64, avoid: u32) -> Vec<Rival> {
    let mut names: Vec<&str> = NAMES.to_vec();
    r.shuffle(&mut names);
    let mut designs: Vec<&Design> = KITES.iter().filter(|d| d.id != avoid).collect();
    r.shuffle(&mut designs);
    // spread the flyers along the rooftops, alternating sides
    (0..count)
        .map(|i| {
            let side = if i % 2 == 0 { 1.0 } else { -1.0 };
            let spread = 0.35 + 0.6 * ((i / 2) as f64 / 2.0).min(1.0);
            let d = designs[i % designs.len()];
            Rival {
                name: names[i % names.len()].into(),
                pattern: d.pattern.into(),
                c1: d.c1.into(),
                c2: d.c2.into(),
                grade: (grade + r.f() * 0.3 - 0.15).max(0.7),
                skill: (skill + r.f() * 0.16 - 0.08).clamp(0.1, 0.95),
                anchor: side * (spread + r.f() * 0.1).min(1.0),
                height: 0.35 + r.f() * 0.6,
                depth: r.f(),
            }
        })
        .collect()
}

impl Sky {
    pub fn level(n: u32, save: &Save) -> Sky {
        let mut r = Rng::new(0x5EED_0000 + n as u64 * 7919);
        let count = rivals_for(n);
        let grade = (0.55 + 0.13 * (n as f64 - 1.0)).min(2.6);
        let skill = (0.12 + 0.06 * n as f64).min(0.9);
        let wind = (0.2 + 0.05 * n as f64).min(1.0) * if r.chance(0.5) { 1.0 } else { -1.0 };
        let i = ((n - 1) % 5) as usize;
        let round = (n - 1) / 5 + 1;
        Sky {
            n,
            name: if round > 1 { format!("{} {}", PLACES[i], round) } else { PLACES[i].into() },
            style: STYLES[i].into(),
            wind,
            time: (80.0 + 12.0 * count as f64).min(140.0),
            rivals: make_rivals(&mut r, count, grade, skill, save.kite),
            me: me(save),
            date: None,
        }
    }

    pub fn daily(date: &str, save: &Save) -> Sky {
        let mut r = Rng::new(seed_of(&format!("patang-daily-{date}")));
        let count = 3 + r.range(0, 1) as usize;
        // the festival sky is about as hard as the player's own next sky, within limits
        let at = save.level.clamp(3, 12) as f64;
        let grade = (0.55 + 0.13 * (at - 1.0)).min(2.4);
        let skill = (0.12 + 0.06 * at).min(0.85);
        let style = *r.pick(&STYLES);
        let wind = (0.3 + r.f() * 0.5) * if r.chance(0.5) { 1.0 } else { -1.0 };
        Sky {
            n: 0,
            name: "Festival Sky".into(),
            style: style.into(),
            wind,
            time: 80.0 + 12.0 * count as f64,
            rivals: make_rivals(&mut r, count, grade, skill, save.kite),
            me: me(save),
            date: Some(date.into()),
        }
    }
}

/// Stars for a round: all cut without losing a kite 3, all cut 2, at least half cut 1.
pub fn stars_for(cuts: u32, total: u32, lost_any: bool) -> u8 {
    if total == 0 {
        return 0;
    }
    if cuts >= total {
        if lost_any { 2 } else { 3 }
    } else if cuts * 2 >= total && cuts > 0 {
        1
    } else {
        0
    }
}

/// Days since 1970-01-01 for a YYYY-MM-DD date (proleptic Gregorian).
pub fn day_number(date: &str) -> Option<i64> {
    let mut it = date.split('-');
    let y: i64 = it.next()?.parse().ok()?;
    let m: i64 = it.next()?.parse().ok()?;
    let d: i64 = it.next()?.parse().ok()?;
    if !(1..=12).contains(&m) || !(1..=31).contains(&d) {
        return None;
    }
    let y = if m <= 2 { y - 1 } else { y };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400;
    let mp = (m + 9) % 12;
    let doy = (153 * mp + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    Some(era * 146097 + doe - 719468)
}

#[derive(Serialize, Deserialize, Default, Clone)]
pub struct Daily {
    pub last: String,
    pub streak: u32,
    pub best: u32,
}

#[derive(Serialize, Deserialize, Default, Clone)]
pub struct Save {
    pub version: u32,
    pub level: u32,
    pub stars: Vec<u8>,
    pub coins: u32,
    pub up: Upgrades,
    pub owned: Vec<u32>,
    pub kite: u32,
    pub cuts: u64,
    pub lost: u64,
    pub daily: Daily,
    pub last_coins: u32,
    pub doubled: bool,
}

pub struct Game {
    pub save: Save,
    dirty: bool,
}

impl Game {
    pub fn load(json: Option<&str>) -> Game {
        let mut save: Save = json.and_then(|j| serde_json::from_str(j).ok()).unwrap_or_default();
        save.version = 1;
        if save.level == 0 {
            save.level = 1;
        }
        if !save.owned.contains(&1) {
            save.owned.insert(0, 1);
        }
        if !save.owned.contains(&save.kite) {
            save.kite = 1;
        }
        Game { save, dirty: false }
    }

    pub fn to_json(&self) -> String {
        serde_json::to_string(&self.save).unwrap()
    }

    pub fn take_dirty(&mut self) -> bool {
        std::mem::take(&mut self.dirty)
    }

    fn sky(&self, args: &Value) -> Result<Sky, String> {
        if let Some(date) = args["date"].as_str() {
            day_number(date).ok_or("That date doesn't look right")?;
            return Ok(Sky::daily(date, &self.save));
        }
        let n = args["n"].as_u64().ok_or("Which sky?")? as u32;
        if n == 0 || n > self.save.level {
            return Err("That sky isn't open yet".into());
        }
        Ok(Sky::level(n, &self.save))
    }

    fn state(&self, today: Option<&str>) -> Value {
        let s = &self.save;
        let ups: Vec<Value> = UPGRADES
            .iter()
            .map(|(w, p)| {
                let have = s.up.get(w).unwrap_or(0);
                json!({"what": w, "have": have, "max": p.len(), "price": price(w, have)})
            })
            .collect();
        let kites: Vec<Value> = KITES
            .iter()
            .map(|d| json!({"id": d.id, "name": d.name, "pattern": d.pattern, "c1": d.c1, "c2": d.c2, "price": d.price, "owned": s.owned.contains(&d.id)}))
            .collect();
        // a streak only counts while it's unbroken: played today or yesterday
        let streak = match (today.and_then(day_number), day_number(&s.daily.last)) {
            (Some(t), Some(l)) if t - l <= 1 => s.daily.streak,
            (None, _) => s.daily.streak,
            _ => 0,
        };
        json!({
            "level": s.level,
            "stars": s.stars.iter().map(|&x| x as u32).sum::<u32>(),
            "starsByLevel": s.stars,
            "coins": s.coins,
            "upgrades": ups,
            "kites": kites,
            "kite": s.kite,
            "cuts": s.cuts,
            "daily": {"done": today.is_some_and(|t| t == s.daily.last), "streak": streak, "best": s.daily.best},
            "canDouble": s.last_coins > 0 && !s.doubled,
        })
    }

    pub fn dispatch(&mut self, cmd: &str, args: &Value) -> Result<Value, String> {
        let today = args["today"].as_str().or(args["date"].as_str());
        match cmd {
            "state" => Ok(self.state(today)),
            "level" | "daily" => Ok(serde_json::to_value(self.sky(args)?).unwrap()),
            "finish" => {
                let sky = self.sky(args)?;
                let total = sky.rivals.len() as u32;
                let cuts = args["cuts"].as_u64().ok_or("How many kites were cut?")? as u32;
                if cuts > total {
                    return Err("More kites cut than were flying".into());
                }
                let lost_any = args["lostAny"].as_bool().unwrap_or(false);
                let left = args["left"].as_f64().unwrap_or(0.0).clamp(0.0, sky.time);
                let stars = stars_for(cuts, total, lost_any);
                let all = cuts == total;
                let mut coins = 25 * cuts + 15 * stars as u32 + if all { (left / 2.0) as u32 } else { 0 };
                let s = &mut self.save;
                let mut best = false;
                let mut streak = s.daily.streak;
                let mut first_today = false;
                if let Some(date) = &sky.date {
                    // the festival sky pays double the first time it's cleared each day
                    if stars >= 1 && s.daily.last != *date {
                        first_today = true;
                        let (t, l) = (day_number(date).unwrap_or(0), day_number(&s.daily.last));
                        streak = if l == Some(t - 1) { s.daily.streak + 1 } else { 1 };
                        s.daily.last = date.clone();
                        s.daily.streak = streak;
                        s.daily.best = s.daily.best.max(streak);
                        coins = coins * 2 + 10 * streak.min(10);
                    }
                } else {
                    let i = (sky.n - 1) as usize;
                    if s.stars.len() <= i {
                        s.stars.resize(i + 1, 0);
                    }
                    best = stars > s.stars[i];
                    s.stars[i] = s.stars[i].max(stars);
                    if stars >= 1 && sky.n == s.level {
                        s.level += 1;
                    }
                }
                s.coins += coins;
                s.last_coins = coins;
                s.doubled = false;
                s.cuts += cuts as u64;
                if lost_any {
                    s.lost += 1;
                }
                self.dirty = true;
                Ok(json!({
                    "cuts": cuts, "total": total, "stars": stars, "best": best, "passed": stars >= 1,
                    "all": all, "coins": coins, "next": sky.n + 1, "daily": sky.date.is_some(),
                    "firstToday": first_today, "streak": streak, "state": self.state(today),
                }))
            }
            "double" => {
                let s = &mut self.save;
                if s.last_coins == 0 || s.doubled {
                    return Err("Nothing to double".into());
                }
                s.coins += s.last_coins;
                s.doubled = true;
                self.dirty = true;
                Ok(self.state(today))
            }
            "upgrade" => {
                let what = args["what"].as_str().unwrap_or("");
                let have = self.save.up.get(what).ok_or("No such upgrade")?;
                let p = price(what, have).ok_or("Already at the top")?;
                if self.save.coins < p {
                    return Err("Not enough coins yet".into());
                }
                self.save.coins -= p;
                match what {
                    "string" => self.save.up.string += 1,
                    "agility" => self.save.up.agility += 1,
                    _ => self.save.up.spare += 1,
                }
                self.dirty = true;
                Ok(self.state(today))
            }
            "buy" => {
                let id = args["kite"].as_u64().ok_or("Which kite?")? as u32;
                let d = design(id).ok_or("No such kite")?;
                if self.save.owned.contains(&id) {
                    return Err("You already have that kite".into());
                }
                if self.save.coins < d.price {
                    return Err("Not enough coins yet".into());
                }
                self.save.coins -= d.price;
                self.save.owned.push(id);
                self.save.kite = id;
                self.dirty = true;
                Ok(self.state(today))
            }
            "choose" => {
                let id = args["kite"].as_u64().ok_or("Which kite?")? as u32;
                if !self.save.owned.contains(&id) {
                    return Err("That kite isn't yours yet".into());
                }
                self.save.kite = id;
                self.dirty = true;
                Ok(self.state(today))
            }
            "reset" => {
                *self = Game::load(None);
                self.dirty = true;
                Ok(self.state(today))
            }
            _ => Err(format!("Unknown command {cmd}")),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn run(g: &mut Game, cmd: &str, args: Value) -> Value {
        g.dispatch(cmd, &args).unwrap()
    }

    #[test]
    fn skies_get_harder_and_stay_the_same() {
        let g = Game::load(None);
        let a = Sky::level(1, &g.save);
        let b = Sky::level(12, &g.save);
        assert_eq!(a.rivals.len(), 1);
        assert_eq!(b.rivals.len(), 5);
        assert!(b.rivals.iter().map(|r| r.grade).sum::<f64>() / 5.0 > a.rivals[0].grade);
        assert!(b.wind.abs() > a.wind.abs());
        let a2 = Sky::level(1, &g.save);
        assert_eq!(a.rivals[0].name, a2.rivals[0].name);
        assert_eq!(a.style, "morning");
        assert_eq!(Sky::level(5, &g.save).style, "night");
        assert_eq!(Sky::level(6, &g.save).name, "Old City Terrace 2");
        // flyers stand on both sides
        let s = Sky::level(8, &g.save);
        assert!(s.rivals.iter().any(|r| r.anchor < 0.0) && s.rivals.iter().any(|r| r.anchor > 0.0));
    }

    #[test]
    fn stars_and_unlocking() {
        assert_eq!(stars_for(0, 2, false), 0);
        assert_eq!(stars_for(1, 2, false), 1);
        assert_eq!(stars_for(2, 2, true), 2);
        assert_eq!(stars_for(2, 2, false), 3);
        assert_eq!(stars_for(1, 3, false), 0);
        let mut g = Game::load(None);
        assert!(g.dispatch("level", &json!({"n": 2})).is_err());
        let r = run(&mut g, "finish", json!({"n": 1, "cuts": 1, "lostAny": false, "left": 40}));
        assert_eq!(r["stars"], 3);
        assert_eq!(r["coins"], 25 + 45 + 20);
        assert_eq!(g.save.level, 2);
        assert!(g.take_dirty());
        // a failed round doesn't open the next sky but still pays for cuts
        let r = run(&mut g, "finish", json!({"n": 2, "cuts": 0, "lostAny": true}));
        assert_eq!(r["passed"], false);
        assert_eq!(g.save.level, 2);
        assert!(g.dispatch("finish", &json!({"n": 2, "cuts": 3})).is_err());
    }

    #[test]
    fn double_once() {
        let mut g = Game::load(None);
        run(&mut g, "finish", json!({"n": 1, "cuts": 1, "left": 0}));
        let c = g.save.coins;
        run(&mut g, "double", json!({}));
        assert_eq!(g.save.coins, c * 2);
        assert!(g.dispatch("double", &json!({})).is_err());
    }

    #[test]
    fn daily_streak_and_double_pay() {
        let mut g = Game::load(None);
        let sky = Sky::daily("2027-01-14", &g.save);
        assert!(sky.rivals.len() >= 3);
        let total = sky.rivals.len();
        let r = run(&mut g, "finish", json!({"date": "2027-01-14", "cuts": total, "lostAny": false, "left": 0}));
        assert_eq!(r["firstToday"], true);
        assert_eq!(r["streak"], 1);
        assert_eq!(r["coins"].as_u64().unwrap(), ((25 * total as u64) + 45) * 2 + 10);
        // replaying the same day pays normally and keeps the streak
        let r = run(&mut g, "finish", json!({"date": "2027-01-14", "cuts": total, "left": 0}));
        assert_eq!(r["firstToday"], false);
        let t15 = Sky::daily("2027-01-15", &g.save).rivals.len();
        run(&mut g, "finish", json!({"date": "2027-01-15", "cuts": t15, "left": 0}));
        assert_eq!(g.save.daily.streak, 2);
        let st = run(&mut g, "state", json!({"today": "2027-01-15"}));
        assert_eq!(st["daily"]["done"], true);
        assert_eq!(st["daily"]["streak"], 2);
        // a missed day breaks it
        let st = run(&mut g, "state", json!({"today": "2027-01-17"}));
        assert_eq!(st["daily"]["streak"], 0);
        let t17 = Sky::daily("2027-01-17", &g.save).rivals.len();
        run(&mut g, "finish", json!({"date": "2027-01-17", "cuts": t17, "left": 0}));
        assert_eq!(g.save.daily.streak, 1);
        assert_eq!(g.save.daily.best, 2);
        // levels are untouched by the daily
        assert_eq!(g.save.level, 1);
    }

    #[test]
    fn dates() {
        assert_eq!(day_number("1970-01-01"), Some(0));
        assert_eq!(day_number("2000-03-01"), Some(11017));
        assert_eq!(day_number("2027-01-01").unwrap() - day_number("2026-12-31").unwrap(), 1);
        assert_eq!(day_number("2028-03-01").unwrap() - day_number("2028-02-28").unwrap(), 2);
        assert_eq!(day_number("nope"), None);
    }

    #[test]
    fn shop() {
        let mut g = Game::load(None);
        assert!(g.dispatch("buy", &json!({"kite": 2})).is_err());
        g.save.coins = 1000;
        run(&mut g, "upgrade", json!({"what": "string"}));
        assert_eq!(g.save.coins, 900);
        assert_eq!(Sky::level(1, &g.save).me.grade, 1.25);
        run(&mut g, "buy", json!({"kite": 2}));
        assert_eq!(g.save.kite, 2);
        assert_eq!(g.save.coins, 780);
        assert_eq!(Sky::level(1, &g.save).me.pattern, "circle");
        // the rivals never fly the player's own design
        assert!(Sky::level(9, &g.save).rivals.iter().all(|r| r.pattern != "circle" || r.c1 != "#38BDF8"));
        run(&mut g, "choose", json!({"kite": 1}));
        assert!(g.dispatch("choose", &json!({"kite": 3})).is_err());
        assert!(g.dispatch("buy", &json!({"kite": 2})).is_err());
        g.save.coins = 5000;
        run(&mut g, "upgrade", json!({"what": "spare"}));
        run(&mut g, "upgrade", json!({"what": "spare"}));
        assert!(g.dispatch("upgrade", &json!({"what": "spare"})).is_err());
        assert_eq!(Sky::level(1, &g.save).me.spares, 2);
        // progress survives a save and load
        let g2 = Game::load(Some(&g.to_json()));
        assert_eq!(g2.save.owned, vec![1, 2]);
        assert_eq!(g2.save.up.spare, 2);
        let st = run(&mut Game::load(Some(&g.to_json())), "state", json!({}));
        assert_eq!(st["kites"].as_array().unwrap().len(), 12);
    }

    #[test]
    fn reset_starts_over() {
        let mut g = Game::load(None);
        g.save.coins = 300;
        g.save.level = 4;
        run(&mut g, "reset", json!({}));
        assert_eq!(g.save.level, 1);
        assert_eq!(g.save.coins, 0);
        assert_eq!(g.save.owned, vec![1]);
    }
}
