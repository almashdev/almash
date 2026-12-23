#!/usr/bin/env python3
"""No deploy without the full checks (REQ-060): fails when a job that calls deploy-brand.yml does not need the job `check`.
   deploy-needs-check.py WORKFLOWS_DIR     run by deploy-brand.yml on the brand being deployed, before anything is built"""
import glob
import sys

import yaml


def problems(folder):
    out, seen = [], 0
    for path in sorted(glob.glob(folder + '/*.yml') + glob.glob(folder + '/*.yaml')):
        with open(path, encoding='utf8') as f:
            jobs = (yaml.safe_load(f) or {}).get('jobs') or {}
        for name, job in jobs.items():
            if 'deploy-brand.yml' not in str(job.get('uses', '')):
                continue
            seen += 1
            needs = job.get('needs') or []
            needs = [needs] if isinstance(needs, str) else needs
            if 'check' not in needs:
                out.append(f'{path}: job {name} deploys without needs: check')
            elif 'check' not in jobs:
                out.append(f'{path}: job {name} needs check, and there is no such job')
            # always() and !cancelled() would run the deploy after a failed check
            if any(w in str(job.get('if', '')) for w in ('always()', 'cancelled()', 'failure()')):
                out.append(f'{path}: job {name} can run after a failed check (its if)')
            if (jobs.get('check') or {}).get('continue-on-error'):
                out.append(f'{path}: the check job may fail without stopping the deploy')
    if not seen:
        out.append(f'{folder}: no job calls deploy-brand.yml')
    return out


if __name__ == '__main__':
    bad = problems(sys.argv[1])
    for line in bad:
        print(f'::error::{line}')
    print('deploy gate: ' + ('FAILED' if bad else 'the deploy needs the full checks'))
    sys.exit(1 if bad else 0)
