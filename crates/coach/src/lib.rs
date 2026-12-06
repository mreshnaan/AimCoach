//! AimCoach's coaching logic: aim scores and ranks, mistake diagnosis and the daily plan.
//! Pure functions over [`model::State`]; storage and UI live elsewhere.
pub mod data;
pub mod dates;
pub mod model;
pub mod sample;
pub mod score;

pub use model::{Skill, Skills, State};
