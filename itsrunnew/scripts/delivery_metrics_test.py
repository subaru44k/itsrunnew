import datetime as dt
import unittest
from delivery_metrics import alert, cost, extract, totals


class DeliveryMetricsTest(unittest.TestCase):
    def test_completed_and_partial_requests(self):
        job = extract("""2026-12-27T01:00:00Z Delivery plan: app changed=308 removed=0 before=58 after=21 deferred=0
2026-12-27T01:00:01Z CloudFront accepted: app paths=21 id=I1
2026-12-27T01:00:02Z Content: 308 changed, 0 removed; CloudFront: 21 paths (I1 completed).""")
        self.assertEqual(job[1], [['app', 308, 0, 58, 21, 0]])
        self.assertEqual(len(job[0]), 1)
        failed = extract('2026-12-27T01:00:03Z CloudFront accepted: data paths=1 id=I2')
        old = extract('2026-11-30T23:59:59Z Content: 1 changed, 0 removed; CloudFront: 58 paths (I3 completed).')
        self.assertEqual(totals({'1/1': [job, failed, old], '1/2': [job]}, dt.datetime(2026, 12, 1)), (2, 22, 682))

    def test_legacy_and_thresholds(self):
        legacy = extract('2026-12-01T02:03:04.123Z Content: 308 changed, 0 removed; CloudFront: 58 paths (I1 completed).')
        self.assertEqual(legacy[0], [['2026-12', 'I1', 58]])
        self.assertEqual(extract('2026-12-01T00:00:00Z run=123')[2], 123)
        self.assertEqual([alert(n) for n in (799, 800, 899, 900)], ['', '注意', '注意', '警告'])
        self.assertEqual(cost(987), 0)
        self.assertAlmostEqual(cost(1649), 486.75)


if __name__ == '__main__':
    unittest.main()
