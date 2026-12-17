import 'dart:ui';

import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/date_symbol_data_local.dart';

import 'api.dart';
import 'connectivity.dart';
import 'localization.dart';
import 'push.dart';
import 'screens/login_screen.dart';
import 'screens/main_shell.dart';
import 'screens/splash_screen.dart';
import 'theme.dart';
import 'widgets.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  FlutterError.onError = (details) {
    FlutterError.presentError(details);
  };
  PlatformDispatcher.instance.onError = (error, stack) {
    debugPrint('Unhandled error: $error');
    return true;
  };
  ErrorWidget.builder = (_) => const _UnexpectedError();
  await ApiClient.instance.init();
  await PushNotifications.instance.init();
  await AppThemeController.init();
  await AppLanguageController.init();
  await initializeDateFormatting('am');
  ConnectivityService.instance.start();
  runApp(const ListroApp());
}

class _UnexpectedError extends StatelessWidget {
  const _UnexpectedError();

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.current;
    final title = s.t('Something went wrong', 'የተሳሰበ ችግር ተፈጥሯል');
    final message = s.t(
      'Please try again. If the problem continues, restart the app.',
      'እባክዎ እንደገና ይሞክሩ። ችግሩ ከቀጠለ አፑን እንደገና ያስኪዱ።',
    );
    return Directionality(
      textDirection: TextDirection.ltr,
      child: ColoredBox(
        color: const Color(0xFFF6F7FB),
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(28),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.error_outline_rounded, color: Color(0xFFE5484D), size: 42),
                const SizedBox(height: 14),
                Text(
                  title,
                  style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 8),
                Text(
                  message,
                  textAlign: TextAlign.center,
                  style: const TextStyle(color: Color(0xFF667085), height: 1.4),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class ListroApp extends StatelessWidget {
  const ListroApp({super.key});

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<ThemeMode>(
      valueListenable: AppThemeController.mode,
      builder: (context, mode, _) {
        return ValueListenableBuilder<String>(
          valueListenable: AppLanguageController.code,
          builder: (context, languageCode, _) {
            return MaterialApp(
              debugShowCheckedModeBanner: false,
              title: 'Listro',
              locale: Locale(languageCode),
              supportedLocales: const [Locale('en'), Locale('am')],
              localizationsDelegates: const [
                GlobalMaterialLocalizations.delegate,
                GlobalWidgetsLocalizations.delegate,
                GlobalCupertinoLocalizations.delegate,
              ],
              theme: AppTheme.light(),
              darkTheme: AppTheme.dark(),
              themeMode: mode,
              builder: (context, child) =>
                  AppBackground(child: child ?? const SizedBox.shrink()),
              home: SplashScreen(
                next: ApiClient.instance.isSignedIn
                    ? const MainShell()
                    : const LoginScreen(),
              ),
            );
          },
        );
      },
    );
  }
}
