import unittest
from unittest.mock import patch

from showcase_preview import cloud_shell_address, preview


class PreviewBindingTests(unittest.TestCase):
    @patch('showcase_preview.subprocess.check_output')
    def test_cloud_shell_selects_only_private_ipv4(self, addresses):
        addresses.return_value = '127.0.0.1 10.1.2.3 2001:db8::5 203.0.113.2\n'
        self.assertEqual(cloud_shell_address(), '10.1.2.3')

    @patch('showcase_preview.subprocess.check_output')
    def test_cloud_shell_rejects_missing_or_ambiguous_interfaces(self, addresses):
        for output in ('', '127.0.0.1 0.0.0.0 169.254.0.1 8.8.8.8', '172.16.0.2 192.168.1.2'):
            with self.subTest(output=output), self.assertRaises(ValueError):
                addresses.return_value = output
                cloud_shell_address()

    @patch('showcase_preview.PreviewServer', side_effect=OSError)
    @patch('showcase_preview.cloud_shell_address', return_value='10.1.2.3')
    def test_private_interface_requires_explicit_opt_in(self, address, server):
        with self.assertRaises(OSError):
            preview(b'', 60000)
        address.assert_not_called()
        self.assertEqual(server.call_args.args[0], ('127.0.0.1', 60000))
        with self.assertRaises(OSError):
            preview(b'', 60000, cloud_shell=True)
        self.assertEqual(server.call_args.args[0], ('10.1.2.3', 60000))
