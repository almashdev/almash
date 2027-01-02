import Foundation
import Security

// This file takes the place of expo-widgets' own WidgetsStorage.swift when the iPhone project is made (the kit's
// glance-plugin). The original keeps the widget's data in an App Group, which has to be registered by hand in the Apple
// Developer account; a build without it leaves the widget with its starting words and a Live Activity with nothing to draw. A
// keychain group of the same team is shared by the app and its extension with no registration. Items can be read from the
// first unlock after a restart, stay on this phone and are never in a backup. The group's name is in both Info.plists.
public enum WidgetsStorage {
  public static var appGroupIdentifier: String? = nil
  private static let group = Bundle.main.object(forInfoDictionaryKey: "GlanceKeychainGroup") as? String ?? ""

  private static func query(_ key: String) -> [String: Any] {
    [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: "glance",
      kSecAttrAccount as String: key,
      kSecAttrAccessGroup as String: group
    ]
  }

  private static func write(_ value: Any, forKey key: String) {
    guard PropertyListSerialization.propertyList(value, isValidFor: .binary),
          let data = try? PropertyListSerialization.data(fromPropertyList: value, format: .binary, options: 0) else {
      return
    }
    let new: [String: Any] = [
      kSecValueData as String: data,
      kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
    ]
    var status = SecItemUpdate(query(key) as CFDictionary, new as CFDictionary)
    if status == errSecItemNotFound {
      status = SecItemAdd(query(key).merging(new) { $1 } as CFDictionary, nil)
    }
    if status != errSecSuccess {
      NSLog("[Glance] %@ was not kept: %d", key, status)
    }
  }

  private static func read(_ key: String) -> Any? {
    var q = query(key)
    q[kSecReturnData as String] = true
    q[kSecMatchLimit as String] = kSecMatchLimitOne
    var out: AnyObject?
    guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let data = out as? Data else { return nil }
    return try? PropertyListSerialization.propertyList(from: data, options: [], format: nil)
  }

  static func set(_ value: [String: Any], forKey key: String) { write(value, forKey: key) }
  static func set(_ value: [[String: Any]], forKey key: String) { write(value, forKey: key) }
  static func set(_ value: String, forKey key: String) { write(value, forKey: key) }
  static func set(_ value: Data, forKey key: String) { write(value, forKey: key) }

  public static func getDictionary(forKey key: String) -> [String: Any]? { read(key) as? [String: Any] }
  public static func getArray(forKey key: String) -> [Any]? { read(key) as? [Any] }
  public static func getData(forKey key: String) -> Data? { read(key) as? Data }
  public static func getString(forKey key: String) -> String? { read(key) as? String }

  static func removeObject(forKey key: String) { SecItemDelete(query(key) as CFDictionary) }
}
