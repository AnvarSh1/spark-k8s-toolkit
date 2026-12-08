#!/usr/bin/env bash
# Fake spark-submit for integration testing.
# Prints a driver pod name to stdout and exits 0.
# Set FAKE_SPARK_SUBMIT_FAIL=1 to simulate failure.

if [ "${FAKE_SPARK_SUBMIT_FAIL}" = "1" ]; then
  echo "Exception in thread \"main\" org.apache.spark.SparkException: boom" >&2
  exit 1
fi

POD_NAME="test-driver-$(date +%s)"
echo "pod name: ${POD_NAME}"
echo "submitting with args: $*" >&2
exit 0
