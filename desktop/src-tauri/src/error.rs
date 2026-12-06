//! The error every command returns; the UI receives it as `{ message }`.
use serde::Serialize;

#[derive(Debug, Serialize)]
pub struct AppError {
    message: String,
}

impl<E: Into<anyhow::Error>> From<E> for AppError {
    fn from(e: E) -> Self {
        AppError { message: format!("{:#}", e.into()) }
    }
}

pub type CmdResult<T> = Result<T, AppError>;
