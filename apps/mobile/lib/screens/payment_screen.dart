import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import '../api.dart';
import '../models.dart';
import '../theme.dart';
import '../widgets.dart';

class PaymentScreen extends StatefulWidget {
  final String orderId;
  final String kind;
  final double suggestedAmount;
  final String bookingCode;

  const PaymentScreen({
    super.key,
    required this.orderId,
    required this.kind,
    required this.suggestedAmount,
    required this.bookingCode,
  });

  @override
  State<PaymentScreen> createState() => _PaymentScreenState();
}

class _PaymentScreenState extends State<PaymentScreen> {
  final _formKey = GlobalKey<FormState>();
  final _amountController = TextEditingController();
  final _referenceController = TextEditingController();
  final _notesController = TextEditingController();
  String _method = 'TELEBIRR';
  bool _saving = false;
  String? _error;
  SupportContact? _support;
  Uint8List? _receiptBytes;
  String? _receiptName;
  String? _receiptContentType;

  static const _methods = ['TELEBIRR', 'CBE_BIRR', 'BANK_TRANSFER', 'CARD', 'OTHER'];
  static const _receiptContentTypes = ['image/jpeg', 'image/png', 'image/webp'];

  @override
  void initState() {
    super.initState();
    _amountController.text = widget.suggestedAmount.toStringAsFixed(0);
    _referenceController.text = 'LST-${DateTime.now().millisecondsSinceEpoch}';
    _loadSupport();
  }

  Future<void> _loadSupport() async {
    try {
      final contact = await ApiClient.instance.supportContact();
      if (mounted) setState(() => _support = contact);
    } catch (_) {}
  }

  String? _contentTypeFor(String name, String? mimeType) {
    if (mimeType != null && _receiptContentTypes.contains(mimeType)) return mimeType;
    final lower = name.toLowerCase();
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.webp')) return 'image/webp';
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
    return null;
  }

  void _showError(String message) {
    if (!mounted) return;
    setState(() => _error = message);
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(message), backgroundColor: AppColors.rose));
  }

  Future<void> _pickReceipt() async {
    try {
      final picked = await ImagePicker().pickImage(
        source: ImageSource.gallery,
        maxWidth: 1800,
        maxHeight: 1800,
        imageQuality: 85,
      );
      if (picked == null) return;
      final bytes = await picked.readAsBytes();
      if (bytes.length > 10 * 1024 * 1024) {
        _showError('Receipt image must be 10MB or smaller');
        return;
      }
      final contentType = _contentTypeFor(picked.name, picked.mimeType);
      if (contentType == null) {
        _showError('Receipt must be a JPG, PNG or WebP image');
        return;
      }
      if (!mounted) return;
      setState(() {
        _receiptBytes = bytes;
        _receiptName = picked.name;
        _receiptContentType = contentType;
        _error = null;
      });
    } catch (error) {
      _showError(friendlyError(error));
    }
  }

  @override
  void dispose() {
    _amountController.dispose();
    _referenceController.dispose();
    _notesController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    final receiptBytes = _receiptBytes;
    final receiptName = _receiptName;
    final receiptContentType = _receiptContentType;
    if (receiptBytes == null || receiptName == null || receiptContentType == null) {
      _showError('Upload a clear receipt image before submitting');
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      final signed = await ApiClient.instance.signReceiptUpload(
        fileName: receiptName,
        contentType: receiptContentType,
        sizeBytes: receiptBytes.length,
      );
      final uploadUrl = signed['uploadUrl'] as String?;
      final assetId = signed['assetId'] as String?;
      if (uploadUrl == null || assetId == null) {
        throw ApiException('Receipt upload could not be started', 500);
      }
      await ApiClient.instance.uploadToSignedUrl(
        uploadUrl,
        receiptBytes,
        receiptContentType,
      );
      await ApiClient.instance.recordPayment(
        widget.orderId,
        amount: double.parse(_amountController.text),
        method: _method,
        kind: widget.kind,
        reference: _referenceController.text.trim(),
        receiptAssetId: assetId,
        notes: _notesController.text.trim().isEmpty ? null : _notesController.text.trim(),
      );
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } catch (error) {
      if (!mounted) return;
      final message = friendlyError(error);
      setState(() => _error = message);
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(
          SnackBar(
            content: Text(message),
            backgroundColor: AppColors.rose,
          ),
        );
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDeposit = widget.kind == 'DEPOSIT';
    return Scaffold(
      appBar: AppBar(
        title: Text(isDeposit ? 'Pay 50% deposit' : 'Pay final balance'),
        actions: const [
          Padding(
            padding: EdgeInsets.only(right: 12),
            child: ConnectionIndicator(),
          ),
        ],
      ),
      body: Form(
        key: _formKey,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(18, 12, 18, 30),
          children: [
            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(22),
                gradient: const LinearGradient(
                  colors: [AppColors.navy, Color(0xFF273556)],
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(widget.bookingCode,
                      style: const TextStyle(color: Color(0xFFB9C5DA), fontSize: 12)),
                  const SizedBox(height: 8),
                  Text(
                    money(widget.suggestedAmount),
                    style: const TextStyle(color: Colors.white, fontSize: 28, fontWeight: FontWeight.w800),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    isDeposit
                        ? 'Pay at least half now. Your manager verifies the payment before confirming the order.'
                        : 'Pay the remaining balance after delivery. Your manager verifies the payment.',
                    style: const TextStyle(color: Color(0xFFB9C5DA), fontSize: 12, height: 1.4),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 24),
            TextFormField(
              controller: _amountController,
              keyboardType: const TextInputType.numberWithOptions(decimal: true),
              decoration: const InputDecoration(labelText: 'Amount (ETB)'),
              validator: (value) {
                final amount = double.tryParse(value ?? '');
                if (amount == null || amount <= 0) return 'Enter a valid amount';
                if (isDeposit && amount + 0.01 < widget.suggestedAmount) {
                  return 'Deposit must be at least ${widget.suggestedAmount.toStringAsFixed(0)} ETB';
                }
                return null;
              },
            ),
            const SizedBox(height: 16),
            DropdownButtonFormField<String>(
              initialValue: _method,
              decoration: const InputDecoration(labelText: 'Payment method'),
              items: [
                for (final method in _methods)
                  DropdownMenuItem(
                    value: method,
                    child: Text(method.replaceAll('_', ' ')),
                  ),
              ],
              onChanged: (value) => setState(() => _method = value ?? _methods.first),
            ),
            const SizedBox(height: 16),
            TextFormField(
              controller: _referenceController,
              decoration: const InputDecoration(
                labelText: 'Transaction reference',
                hintText: 'e.g. Telebirr receipt number',
              ),
              validator: (value) => (value == null || value.trim().isEmpty)
                  ? 'Enter the transaction reference'
                  : null,
            ),
            const SizedBox(height: 20),
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: const Color(0xFFE0E4EC)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Payment receipt',
                    style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13),
                  ),
                  const SizedBox(height: 4),
                  const Text(
                    'Required for every payment. Upload a clear screenshot or photo showing the amount, date and transaction details.',
                    style: TextStyle(color: AppColors.muted, fontSize: 11, height: 1.4),
                  ),
                  if (_receiptBytes != null) ...[
                    const SizedBox(height: 12),
                    ClipRRect(
                      borderRadius: BorderRadius.circular(12),
                      child: Image.memory(
                        _receiptBytes!,
                        height: 170,
                        width: double.infinity,
                        fit: BoxFit.cover,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      _receiptName ?? 'Receipt selected',
                      style: const TextStyle(color: AppColors.muted, fontSize: 11),
                    ),
                  ],
                  const SizedBox(height: 12),
                  OutlinedButton.icon(
                    onPressed: _saving ? null : _pickReceipt,
                    icon: const Icon(Icons.upload_file_rounded, size: 18),
                    label: Text(_receiptBytes == null ? 'Upload receipt image' : 'Replace receipt'),
                  ),
                  if (_receiptBytes == null) ...[
                    const SizedBox(height: 6),
                    const Text(
                      'A transaction reference alone is not accepted.',
                      style: TextStyle(color: AppColors.rose, fontSize: 11),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 16),
            TextFormField(
              controller: _notesController,
              maxLines: 3,
              decoration: const InputDecoration(labelText: 'Notes (optional)'),
            ),
            if (_error != null) ...[
              const SizedBox(height: 14),
              Text(_error!, style: const TextStyle(color: AppColors.rose, fontSize: 12)),
            ],
            const SizedBox(height: 24),
            FilledButton(
              onPressed: _saving ? null : _submit,
              child: _saving
                  ? const SizedBox(
                      height: 20,
                      width: 20,
                      child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                    )
                  : Text(isDeposit ? 'Submit deposit' : 'Submit final payment'),
            ),
            const SizedBox(height: 12),
            const Text(
              'Listro never asks customers to claim payment success. A manager verifies your receipt and you will be notified.',
              textAlign: TextAlign.center,
              style: TextStyle(color: AppColors.muted, fontSize: 11, height: 1.4),
            ),
            SupportContactCard(
              contact: _support ?? SupportContact.fallback,
              message:
                  'Submitted payments are reviewed by a manager. ${_support?.verificationNote ?? SupportContact.fallback.verificationNote}',
            ),
          ],
        ),
      ),
    );
  }
}
