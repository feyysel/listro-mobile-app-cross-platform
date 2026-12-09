import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

const String _languageKey = 'listro_language_code';

class AppLanguage {
  final String code;
  final String englishName;
  final String nativeName;

  const AppLanguage(this.code, this.englishName, this.nativeName);
}

const List<AppLanguage> appLanguages = [
  AppLanguage('en', 'English', 'English'),
  AppLanguage('am', 'Amharic', 'አማርኛ'),
];

class AppLanguageController {
  static final ValueNotifier<String> code = ValueNotifier('en');

  static Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    final stored = prefs.getString(_languageKey);
    if (stored != null && appLanguages.any((language) => language.code == stored)) {
      code.value = stored;
    }
    code.addListener(() {
      prefs.setString(_languageKey, code.value);
    });
  }

  static Future<void> setLanguage(String value) async {
    if (!appLanguages.any((language) => language.code == value)) return;
    code.value = value;
  }

  static String labelFor(String value) {
    return appLanguages
        .firstWhere(
          (language) => language.code == value,
          orElse: () => appLanguages.first,
        )
        .nativeName;
  }
}

class AppStrings {
  final String code;

  const AppStrings(this.code);

  static AppStrings of(BuildContext context) {
    return AppStrings(Localizations.localeOf(context).languageCode);
  }

  bool get isAmharic => code == 'am';

  String t(String english, String amharic) => isAmharic ? amharic : english;
}
