import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

const String _themeModeKey = 'listro_theme_mode';

class AppThemeController {
  static final ValueNotifier<ThemeMode> mode = ValueNotifier(ThemeMode.system);

  static Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    mode.value = _fromKey(prefs.getString(_themeModeKey));
    mode.addListener(() {
      prefs.setString(_themeModeKey, _toKey(mode.value));
    });
  }

  static Future<void> setMode(ThemeMode value) async {
    mode.value = value;
  }

  static bool isDark(BuildContext context) =>
      Theme.of(context).brightness == Brightness.dark;

  static ThemeMode _fromKey(String? value) {
    switch (value) {
      case 'light':
        return ThemeMode.light;
      case 'dark':
        return ThemeMode.dark;
      default:
        return ThemeMode.system;
    }
  }

  static String _toKey(ThemeMode value) {
    switch (value) {
      case ThemeMode.light:
        return 'light';
      case ThemeMode.dark:
        return 'dark';
      case ThemeMode.system:
        return 'system';
    }
  }
}

class AppColors {
  static const Color ink = Color(0xFF101828);
  static const Color muted = Color(0xFF667085);
  static const Color canvas = Color(0xFFF4F6FC);
  static const Color surface = Color(0xFFFFFFFF);
  static const Color primary = Color(0xFF5B5BD6);
  static const Color secondary = Color(0xFF8B5CF6);
  static const Color teal = Color(0xFF0EA5A4);
  static const Color amber = Color(0xFFF59E0B);
  static const Color rose = Color(0xFFE5484D);
  static const Color green = Color(0xFF12A594);
  static const Color navy = Color(0xFF0B1220);

  static const Color canvasStartLight = Color(0xFFEEF1FF);
  static const Color canvasEndLight = Color(0xFFF7F8FC);
  static const Color canvasStartDark = Color(0xFF090F1E);
  static const Color canvasEndDark = Color(0xFF111A2E);
}

class AppGlass {
  static bool isDark(BuildContext context) =>
      Theme.of(context).brightness == Brightness.dark;

  static Color panel(BuildContext context) => isDark(context)
      ? const Color(0xB3151C2D)
      : Colors.white.withValues(alpha: 0.72);

  static Color panelStrong(BuildContext context) => isDark(context)
      ? const Color(0xE6141C2E)
      : Colors.white.withValues(alpha: 0.88);

  static Color border(BuildContext context) => isDark(context)
      ? Colors.white.withValues(alpha: 0.08)
      : Colors.white.withValues(alpha: 0.7);

  static Color hairline(BuildContext context) => isDark(context)
      ? Colors.white.withValues(alpha: 0.06)
      : const Color(0xFF101828).withValues(alpha: 0.06);

  static List<BoxShadow> shadows(BuildContext context) => isDark(context)
      ? [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.45),
            blurRadius: 34,
            offset: const Offset(0, 18),
          ),
        ]
      : [
          BoxShadow(
            color: const Color(0xFF1F2A4A).withValues(alpha: 0.12),
            blurRadius: 34,
            offset: const Offset(0, 18),
          ),
        ];

  static LinearGradient canvasGradient(BuildContext context) =>
      LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: isDark(context)
            ? const [AppColors.canvasStartDark, AppColors.canvasEndDark]
            : const [AppColors.canvasStartLight, AppColors.canvasEndLight],
      );

  static BoxDecoration panelDecoration(
    BuildContext context, {
    double radius = 22,
    bool strong = false,
    Color? tint,
  }) {
    final base = strong ? panelStrong(context) : panel(context);
    final color = tint == null ? base : Color.alphaBlend(tint, base);
    return BoxDecoration(
      borderRadius: BorderRadius.circular(radius),
      border: Border.all(color: border(context)),
      gradient: LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: [
          color,
          (isDark(context) ? const Color(0xFF0E1626) : Colors.white)
              .withValues(alpha: isDark(context) ? 0.5 : 0.55),
        ],
      ),
    );
  }

  static BoxDecoration pill(BuildContext context, {Color? color}) {
    final accent = color ?? Theme.of(context).colorScheme.primary;
    return BoxDecoration(
      borderRadius: BorderRadius.circular(999),
      color: accent.withValues(alpha: isDark(context) ? 0.2 : 0.12),
      border: Border.all(color: accent.withValues(alpha: 0.28)),
    );
  }

  static List<BoxShadow> glow(Color color) => [
        BoxShadow(
          color: color.withValues(alpha: 0.42),
          blurRadius: 26,
          offset: const Offset(0, 12),
        ),
      ];
}

class AppTheme {
  static ThemeData light() => _build(
        scheme: const ColorScheme.light(
          primary: AppColors.primary,
          onPrimary: Colors.white,
          secondary: AppColors.teal,
          onSecondary: Colors.white,
          surface: AppColors.surface,
          error: AppColors.rose,
          onSurface: AppColors.ink,
        ),
        dark: false,
        border: const Color(0xFFE7EAF0),
        input: Colors.white.withValues(alpha: 0.72),
      );

  static ThemeData dark() => _build(
        scheme: const ColorScheme.dark(
          primary: Color(0xFF9C9CFF),
          onPrimary: Color(0xFF15143B),
          secondary: Color(0xFF5EEAD4),
          onSecondary: Color(0xFF062521),
          surface: Color(0xFF151C2D),
          error: Color(0xFFFF8A90),
          onError: Color(0xFF3B0A12),
          onSurface: Color(0xFFE9EDF7),
        ),
        dark: true,
        border: const Color(0xFF26314A),
        input: const Color(0xFF111A2C).withValues(alpha: 0.72),
      );

  static ThemeData _build({
    required ColorScheme scheme,
    required bool dark,
    required Color border,
    required Color input,
  }) {
    final glassColor = dark
        ? const Color(0xFF151C2D).withValues(alpha: 0.62)
        : Colors.white.withValues(alpha: 0.72);
    final glassBorder = dark
        ? Colors.white.withValues(alpha: 0.08)
        : Colors.white.withValues(alpha: 0.72);

    return ThemeData(
      useMaterial3: true,
      colorScheme: scheme,
      scaffoldBackgroundColor: Colors.transparent,
      canvasColor: Colors.transparent,
      splashFactory: InkSparkle.splashFactory,
      appBarTheme: AppBarTheme(
        backgroundColor: Colors.transparent,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        iconTheme: IconThemeData(color: scheme.onSurface),
        titleTextStyle: TextStyle(
          color: scheme.onSurface,
          fontSize: 24,
          fontWeight: FontWeight.w800,
          letterSpacing: -0.6,
        ),
      ),
      cardTheme: CardThemeData(
        color: glassColor,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: const BorderRadius.all(Radius.circular(22)),
          side: BorderSide(color: glassBorder),
        ),
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: dark ? const Color(0xFF141C2E) : Colors.white,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(24),
          side: BorderSide(color: glassBorder),
        ),
      ),
      bottomSheetTheme: BottomSheetThemeData(
        backgroundColor: dark ? const Color(0xFF131B2D) : const Color(0xFFFBFBFE),
        surfaceTintColor: Colors.transparent,
        modalBackgroundColor:
            dark ? const Color(0xFF131B2D) : const Color(0xFFFBFBFE),
        shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(26)),
        ),
      ),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: dark ? const Color(0xF2151C2D) : const Color(0xF21F2937),
        contentTextStyle: const TextStyle(color: Colors.white, fontSize: 13),
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: scheme.primary,
          foregroundColor: scheme.onPrimary,
          elevation: 0,
          minimumSize: const Size.fromHeight(54),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
          textStyle: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: scheme.primary,
          foregroundColor: scheme.onPrimary,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(15)),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: scheme.primary,
          side: BorderSide(color: scheme.primary.withValues(alpha: 0.35)),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: input,
        hoverColor: scheme.primary.withValues(alpha: 0.04),
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(15),
          borderSide: BorderSide(color: border),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(15),
          borderSide: BorderSide(color: border),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(15),
          borderSide: BorderSide(color: scheme.primary, width: 1.6),
        ),
      ),
      dividerTheme: DividerThemeData(
        color: dark
            ? Colors.white.withValues(alpha: 0.06)
            : const Color(0xFF101828).withValues(alpha: 0.06),
        thickness: 1,
      ),
      bottomNavigationBarTheme: BottomNavigationBarThemeData(
        backgroundColor: Colors.transparent,
        selectedItemColor: scheme.primary,
        unselectedItemColor: scheme.onSurface.withValues(alpha: 0.56),
        type: BottomNavigationBarType.fixed,
        showSelectedLabels: true,
        showUnselectedLabels: true,
        elevation: 0,
      ),
      listTileTheme: ListTileThemeData(
        iconColor: scheme.primary,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      ),
    );
  }
}
