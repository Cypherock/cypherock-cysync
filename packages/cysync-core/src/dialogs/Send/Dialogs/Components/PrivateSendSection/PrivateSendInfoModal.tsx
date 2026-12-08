import {
  Button,
  DialogBoxFooter,
  LangDisplay,
  ShieldCheck,
} from '@cypherock/cysync-ui';
import React from 'react';
import styled from 'styled-components';

import { selectLanguage, useAppSelector } from '~/store';

import { PrivateSendExplainerTable } from './PrivateSendExplainerTable';

import { useSendDialog } from '../../../context';

// Covers the parent dialog box only (the dialog must be position: relative)
const Overlay = styled.div`
  position: absolute;
  inset: 0;
  z-index: 20;
  display: flex;
  flex-direction: column;
  border-radius: 16px;
  overflow: hidden;
  background: ${({ theme }) => theme.palette.background.primary};
`;

const Content = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 24px;
  padding: 40px 49px 24px;
`;

const IconWrap = styled.div`
  flex-shrink: 0;
  width: 36px;
  height: 36px;
`;

const Inner = styled.div`
  width: 100%;
  max-width: 418px;
  display: flex;
  flex-direction: column;
  gap: 24px;
`;

const Heading = styled.h2`
  margin: 0;
  font-family: Poppins, sans-serif;
  font-weight: 400;
  font-size: 20px;
  line-height: 100%;
  letter-spacing: 0%;
  text-align: center;
  color: #ffffff;
`;

const Point = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 16px;
`;

const Badge = styled.div`
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: #27221d;
`;

const BadgeNumber = styled.span`
  font-family: Poppins, sans-serif;
  font-weight: 500;
  font-size: 12px;
  line-height: 100%;
  letter-spacing: 0%;
  background: linear-gradient(90deg, #e9b873 0%, #fedd8f 37%, #b78d51 100%);
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  color: transparent;
`;

const PointText = styled.p`
  margin: 0;
  font-family: Poppins, sans-serif;
  font-weight: 400;
  font-size: 14px;
  line-height: 21px;
  letter-spacing: 0%;
  text-align: left;
  color: #d6cec6;
`;

const ExpectBox = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  box-sizing: border-box;
  padding: 16px;
  border-radius: 8px;
  background: #27221d;
  border: 1px solid #3c3937;
`;

const ExpectTitle = styled.div`
  font-family: Poppins, sans-serif;
  font-weight: 500;
  font-size: 14px;
  line-height: 100%;
  letter-spacing: 0%;
  text-align: left;
  color: #ffffff;
`;

const ExpectItem = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 12px;
`;

const Dot = styled.span`
  flex-shrink: 0;
  width: 6px;
  height: 6px;
  margin-top: 7px;
  border-radius: 50%;
  background: #e9b873;
`;

const ExpectText = styled.span`
  font-family: Poppins, sans-serif;
  font-weight: 400;
  font-size: 13px;
  line-height: 20px;
  letter-spacing: 0%;
  text-align: left;
  color: #8b8682;
`;

export const PrivateSendInfoModal: React.FC = () => {
  const { setIsPrivateSend, privateSendInfoMode, setPrivateSendInfoMode } =
    useSendDialog();
  const lang = useAppSelector(selectLanguage);
  const privateText = lang.strings.send.privateSend;
  const isIntro = privateSendInfoMode === 'intro';
  const introText = privateText.modal;
  const title = isIntro ? introText.title : privateText.explainer.title;

  const close = () => setPrivateSendInfoMode(undefined);

  return (
    <Overlay>
      <Content>
        <IconWrap>
          <ShieldCheck width={36} height={36} />
        </IconWrap>
        <Inner>
          <Heading>
            <LangDisplay text={title} />
          </Heading>
          {isIntro ? (
            <>
              {introText.points.map((point, index) => (
                <Point key={point}>
                  <Badge>
                    <BadgeNumber>{index + 1}</BadgeNumber>
                  </Badge>
                  <PointText>
                    <LangDisplay text={point} />
                  </PointText>
                </Point>
              ))}
              <ExpectBox>
                <ExpectTitle>
                  <LangDisplay text={introText.expectTitle} />
                </ExpectTitle>
                {introText.expect.map(item => (
                  <ExpectItem key={item}>
                    <Dot />
                    <ExpectText>
                      <LangDisplay text={item} />
                    </ExpectText>
                  </ExpectItem>
                ))}
              </ExpectBox>
            </>
          ) : (
            <PrivateSendExplainerTable text={privateText.explainer} />
          )}
        </Inner>
      </Content>
      <DialogBoxFooter>
        {isIntro && (
          <Button
            variant="secondary"
            onClick={() => {
              setIsPrivateSend(false);
              close();
            }}
          >
            <LangDisplay text={privateText.modal.sendPublicly} />
          </Button>
        )}
        <Button variant="primary" onClick={close}>
          <LangDisplay text={privateText.modal.gotIt} />
        </Button>
      </DialogBoxFooter>
    </Overlay>
  );
};
