/**
 * CSInterface - v11.0.0
 * Official Adobe CEP JavaScript Interface Wrapper
 */
function CSInterface() {}

/**
 * User interface colors
 */
function UIColor() {
  this.type = 0;
  this.antialiasLevel = 0;
  this.color = { red: 0, green: 0, blue: 0, alpha: 255 };
}

/**
 * System paths used in CEP
 */
var SystemPath = {
  USER_DATA: "userData",
  COMMON_FILES: "commonFiles",
  MY_DOCUMENTS: "myDocuments",
  APPLICATION: "application",
  EXTENSION: "extension",
  HOST_APPLICATION: "hostApplication"
};

CSInterface.prototype.getHostEnvironment = function() {
  if (window.__adobe_cep__) {
    var hostEnvStr = window.__adobe_cep__.getHostEnvironment();
    try {
      return JSON.parse(hostEnvStr);
    } catch (e) {
      return null;
    }
  }
  return null;
};

CSInterface.prototype.closeExtension = function() {
  if (window.__adobe_cep__) {
    window.__adobe_cep__.closeExtension();
  }
};

CSInterface.prototype.getSystemPath = function(pathType) {
  if (window.__adobe_cep__) {
    var path = window.__adobe_cep__.getSystemPath(pathType);
    var decoded = decodeURI(path);
    var OSVersion = this.getOSInformation();
    if (OSVersion.indexOf("Windows") >= 0) {
      decoded = decoded.replace("file:///", "");
    } else if (OSVersion.indexOf("Mac") >= 0) {
      decoded = decoded.replace("file://", "");
    }
    return decoded;
  }
  return "";
};

CSInterface.prototype.evalScript = function(script, callback) {
  if (window.__adobe_cep__) {
    if (callback === null || callback === undefined) {
      callback = function(result) {};
    }
    window.__adobe_cep__.evalScript(script, callback);
  }
};

CSInterface.prototype.getOSInformation = function() {
  if (window.__adobe_cep__) {
    return window.__adobe_cep__.getOSInformation();
  }
  return "Windows";
};

if (typeof window !== "undefined") {
  window.CSInterface = CSInterface;
  window.SystemPath = SystemPath;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { CSInterface: CSInterface, SystemPath: SystemPath };
}
