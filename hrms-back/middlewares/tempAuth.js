module.exports = (req, res, next) => {
  req.user = {
    id: "123",
    name: "Mock HR Admin",
    role: "HR"
  }
  next()
}
