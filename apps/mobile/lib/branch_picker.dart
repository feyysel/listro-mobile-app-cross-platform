import 'package:flutter/material.dart';

import 'models.dart';
import 'theme.dart';
import 'widgets.dart';

/// Shared branch chooser used during registration and in Profile settings.
Future<BranchModel?> showBranchPicker({
  required BuildContext context,
  required List<BranchModel> branches,
  String? selectedId,
  required String title,
  required String message,
}) {
  return showModalBottomSheet<BranchModel>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (sheetContext) {
      final colors = Theme.of(sheetContext).colorScheme;
      return SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(18, 0, 18, 18),
          child: ConstrainedBox(
            constraints: BoxConstraints(
              maxHeight: MediaQuery.of(sheetContext).size.height * 0.72,
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  title,
                  style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 4),
                Text(
                  message,
                  style: TextStyle(
                    color: colors.onSurface.withValues(alpha: 0.6),
                    fontSize: 12,
                  ),
                ),
                const SizedBox(height: 14),
                Flexible(
                  child: ListView.separated(
                    shrinkWrap: true,
                    itemCount: branches.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 10),
                    itemBuilder: (context, index) {
                      final branch = branches[index];
                      final isSelected = branch.id == selectedId;
                      final detail = [
                        branch.location,
                        branch.distanceLabel,
                      ].where((value) => value.isNotEmpty).join(' · ');
                      return GlassCard(
                        margin: EdgeInsets.zero,
                        child: ListTile(
                          onTap: () => Navigator.of(sheetContext).pop(branch),
                          contentPadding: const EdgeInsets.symmetric(
                            horizontal: 14,
                            vertical: 6,
                          ),
                          leading: CircleAvatar(
                            backgroundColor: colors.primary.withValues(alpha: 0.12),
                            child: Icon(
                              Icons.storefront_rounded,
                              color: colors.primary,
                            ),
                          ),
                          title: Text(
                            branch.name,
                            style: const TextStyle(
                              fontWeight: FontWeight.w800,
                              fontSize: 14,
                            ),
                          ),
                          subtitle: Padding(
                            padding: const EdgeInsets.only(top: 3),
                            child: Text(
                              detail,
                              style: const TextStyle(
                                color: AppColors.muted,
                                fontSize: 11,
                                height: 1.35,
                              ),
                            ),
                          ),
                          trailing: isSelected
                              ? Icon(Icons.check_circle_rounded, color: colors.primary)
                              : const Icon(
                                  Icons.chevron_right_rounded,
                                  color: AppColors.muted,
                                ),
                        ),
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
        ),
      );
    },
  );
}
