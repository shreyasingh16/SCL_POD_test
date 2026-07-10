#!/usr/bin/env python3
import ftplib
import os
import sys


def upload_directory(ftps, local_dir, remote_dir):
    local_dir = os.path.abspath(local_dir)
    for root, dirs, files in os.walk(local_dir):
        rel_root = os.path.relpath(root, local_dir)
        if rel_root == '.':
            rel_root = ''
        remote_path = os.path.join(remote_dir, rel_root).replace('\\', '/')
        try:
            ftps.cwd(remote_path)
        except ftplib.error_perm:
            path_parts = remote_path.strip('/').split('/') if remote_path.strip('/') else []
            current = ''
            for part in path_parts:
                current = current + '/' + part
                try:
                    ftps.cwd(current)
                except ftplib.error_perm:
                    ftps.mkd(current)
                    ftps.cwd(current)
        for filename in files:
            local_file = os.path.join(root, filename)
            if filename.startswith('.'):
                continue
            with open(local_file, 'rb') as f:
                print(f"Uploading {local_file} -> {remote_path}/{filename}")
                ftps.storbinary(f"STOR {filename}", f)
        # return to root remote_dir if necessary
        ftps.cwd(remote_dir)


def deploy(host, username, password, local_dir, remote_dir='/site/wwwroot'):
    print(f"Connecting to {host}")
    ftps = ftplib.FTP_TLS()
    ftps.connect(host, 21, timeout=30)
    ftps.auth()
    ftps.prot_p()
    ftps.login(username, password)
    ftps.set_pasv(True)
    print('Connected. Uploading files...')
    upload_directory(ftps, local_dir, remote_dir)
    ftps.quit()
    print('Deployment complete.')


if __name__ == '__main__':
    if len(sys.argv) != 5:
        print('Usage: python3 deploy_azure_ftp.py <host> <username> <password> <local_folder>')
        print('Example: python3 deploy_azure_ftp.py waws-prod-dxb-021.ftp.azurewebsites.windows.net "sr-app-qpi-fe-uat-01$sr-app-qpi-fe-uat-01" "PASSWORD" dist')
        sys.exit(1)

    host = sys.argv[1]
    username = sys.argv[2]
    password = sys.argv[3]
    local_folder = sys.argv[4]

    deploy(host, username, password, local_folder)
