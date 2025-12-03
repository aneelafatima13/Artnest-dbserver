// utils/UserSession.js
export default class LoginUser {
  constructor(session) {
    this.session = session;
  }

  get id() {
    return this.session.user?.id;
  }

  get username() {
    return this.session.user?.username;
  }

  get roleId() {
    return this.session.user?.roleId;
  }

  setUser(userData) {
    this.session.user = {
      id: userData.Id,
      username: userData.UserName,
      roleId: userData.RoleId
    };
  }

  clear() {
    delete this.session.user;
  }
}
