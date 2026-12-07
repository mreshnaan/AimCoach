//! AimCoach's coaching logic: aim scores and ranks, mistake diagnosis and the daily plan.
//! Pure functions over [`model::State`]; storage and UI live elsewhere.
pub mod data;
pub mod dates;
pub mod diagnose;
pub mod model;
pub mod plan;
pub mod practice;
pub mod routine;
pub mod sample;
pub mod score;
pub mod text;
pub mod video;

pub use model::{Skill, Skills, State};
