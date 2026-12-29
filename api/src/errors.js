// An error whose message is meant for the person using the site. app.js sends it as { error, code }.
export class UserError extends Error {
  constructor(status, message, code) {
    super(message)
    this.status = status
    this.userMessage = message
    this.code = code
  }
}
